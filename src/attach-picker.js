// 대화 입력 칸의 파일 붙이기: 📎 버튼, 붙여넣기·끌어 놓기, 보낼 파일 칩 목록. 묻기·대화·더 물어보기 입력 칸이 같이 쓴다.
import { h } from './dom.js';
import { MAX_FILES } from './attachments.js';
import { ACCEPT, readAttachment } from './attachment-read.js';
import { fileChips } from './attach-chips.js';

// form 에 📎 버튼을, textarea 뒤에 칩 목록과 안내 줄을 넣는다.
// 돌려주는 값: { reading: 읽는 중인 파일이 있는지, ready(): 다 읽기를 기다림, files: 붙인 파일 목록,
//   take(): 목록을 비우며 돌려줌, restore(files): 보내기 실패 때 되돌림, clear() }.
// 보내는 쪽은 reading 일 때만 ready() 를 기다린다. 늘 기다리면 파일이 없어도 보내기가 한 박자 늦게 시작된다.
export function attachPicker(form, textarea) {
  let files = [];
  let reading = Promise.resolve();
  let readingCount = 0;
  const input = h('input', { type: 'file', multiple: true, accept: ACCEPT, hidden: true, class: 'attach-input' });
  const button = h('button', { type: 'button', class: 'attach-btn', title: '파일 붙이기 (사진·PDF·글 파일)', 'aria-label': '파일 붙이기' }, '📎');
  const list = h('div', { class: 'attach-list', hidden: true });
  const note = h('p', { class: 'attach-note muted small', hidden: true });

  function render() {
    list.replaceChildren();
    list.hidden = !files.length;
    if (files.length) {
      list.append(
        fileChips(files, {
          onRemove: (f) => {
            files = files.filter((x) => x !== f);
            render();
          },
        }),
      );
    }
  }

  function showNote(lines) {
    note.textContent = lines.join(' ');
    note.hidden = !lines.length;
  }

  // 파일들을 읽어 목록에 더한다. 받지 못한 파일은 안내 줄에 이유를 적는다.
  function add(picked) {
    const chosen = [...picked];
    if (!chosen.length) return;
    readingCount += 1;
    reading = reading.then(async () => {
      const errors = [];
      for (const file of chosen) {
        if (files.length >= MAX_FILES) {
          errors.push(`질문 하나에 파일은 ${MAX_FILES}개까지예요.`);
          break;
        }
        try {
          const result = await readAttachment(file);
          if (result.error) errors.push(result.error);
          else files.push(result.file);
        } catch {
          errors.push(`「${file.name}」: 파일을 읽지 못했어요.`);
        }
      }
      showNote(errors);
      render();
      readingCount -= 1;
    });
  }

  button.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    add(input.files);
    input.value = '';
  });
  // 복사한 사진이나 파일을 입력 칸에 붙여넣으면 붙인다. 글만 붙여넣으면 그대로 둔다.
  textarea.addEventListener('paste', (event) => {
    const pasted = event.clipboardData?.files;
    if (!pasted?.length) return;
    event.preventDefault();
    add(pasted);
  });
  form.addEventListener('dragover', (event) => {
    if ([...(event.dataTransfer?.types ?? [])].includes('Files')) event.preventDefault();
  });
  form.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    add(event.dataTransfer.files);
  });

  // 📎 는 보내기 버튼 뒤에 넣고 CSS order 로 앞에 보인다. 그래야 form 의 첫 버튼이 계속 보내기 버튼이다.
  form.querySelector('button[type="submit"]').after(button);
  textarea.after(list, note);
  form.append(input);

  return {
    get reading() {
      return readingCount > 0;
    },
    ready() {
      return reading;
    },
    get files() {
      return files;
    },
    take() {
      const taken = files;
      files = [];
      showNote([]);
      render();
      return taken;
    },
    restore(back) {
      files = [...back, ...files].slice(0, MAX_FILES);
      render();
    },
    clear() {
      files = [];
      showNote([]);
      render();
    },
  };
}
