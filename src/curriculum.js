// 「배우기」 의 단계 목록: 외국어마다 처음부터 차례로 배우는 수업 단계. id 는 배운 표시 (lesson.js) 에 쓰므로 바꾸지 않는다.
// goal 은 수업 프롬프트 (language-prompts.js 의 lessonRules) 에 들어간다.
export const CURRICULUM = {
  en: [
    { id: 'en-01', title: '발음: 한국어에 없는 소리', goal: 'f, v, th, r 과 l, 짧은 모음과 긴 모음을 구분해 듣고 소리 낸다.' },
    { id: 'en-02', title: 'be동사와 기본 문장', goal: 'am, is, are 로 「나는 ~이다」, 「그것은 ~하다」 문장을 만든다.' },
    { id: 'en-03', title: '일반동사 현재형', goal: '일반동사 문장을 만들고 3인칭 단수 -s 를 붙인다.' },
    { id: 'en-04', title: '의문문과 부정문', goal: 'do, does, be동사로 묻고 부정한다. 의문사 what, where, when 을 쓴다.' },
    { id: 'en-05', title: '현재진행형', goal: 'be + -ing 로 지금 하고 있는 일을 말하고, 현재형과 구분한다.' },
    { id: 'en-06', title: '과거형', goal: '규칙 동사 -ed 와 자주 쓰는 불규칙 동사로 지난 일을 말한다.' },
    { id: 'en-07', title: '미래 표현', goal: 'will 과 be going to 로 앞으로의 일을 말하고 둘의 차이를 안다.' },
    { id: 'en-08', title: '조동사 can, should, must', goal: '능력, 조언, 의무를 조동사로 말한다.' },
    { id: 'en-09', title: '현재완료', goal: 'have + p.p. 로 경험, 계속, 완료를 말하고 과거형과 구분한다.' },
    { id: 'en-10', title: '비교급과 최상급', goal: '-er, -est, more, most 로 비교한다.' },
    { id: 'en-11', title: '수동태', goal: 'be + p.p. 로 「~되다」 문장을 만들고 언제 쓰는지 안다.' },
    { id: 'en-12', title: '관계대명사', goal: 'who, which, that 으로 명사를 뒤에서 꾸민다.' },
    { id: 'en-13', title: '가정법', goal: 'if 문장으로 실제와 반대되는 일을 말한다.' },
    { id: 'en-14', title: '개발 문서 읽기', goal: 'API 문서와 오류 메시지에 자주 나오는 표현 (deprecated, returns, must be, optional) 을 읽는다.' },
  ],
  ja: [
    { id: 'ja-01', title: '히라가나 1: あ~な행', goal: 'あ행부터 な행까지 25자를 읽고 소리 낸다.' },
    { id: 'ja-02', title: '히라가나 2: は~ん행', goal: 'は행부터 ん까지 21자를 읽고 소리 낸다.' },
    { id: 'ja-03', title: '탁음·요음·촉음·장음', goal: 'が, ぱ, きゃ, っ, 장음을 읽고 낱말 안에서 구분한다.' },
    { id: 'ja-04', title: '가타카나', goal: '가타카나를 읽고, 외래어 (コーヒー, パソコン) 를 읽는다.' },
    { id: 'ja-05', title: '인사와 자기소개', goal: '하루 인사, 감사와 사과, はじめまして 로 시작하는 자기소개를 한다.' },
    { id: 'ja-06', title: '명사 문장: です', goal: '「AはBです」, 「AはBではありません」, 「Bですか」 를 만든다.' },
    { id: 'ja-07', title: 'こそあど: これ·それ·あれ', goal: '가리키는 말을 거리에 따라 고르고 どれ, どこ 로 묻는다.' },
    { id: 'ja-08', title: '조사 は·が·を·に·で', goal: '기본 조사 다섯 개의 쓰임을 구분한다.' },
    { id: 'ja-09', title: '숫자, 시간, 날짜', goal: '숫자를 읽고, 몇 시 몇 분과 날짜를 말한다.' },
    { id: 'ja-10', title: 'い형용사와 な형용사', goal: '두 형용사의 현재, 부정, 명사 수식 꼴을 만든다.' },
    { id: 'ja-11', title: '동사 ます형', goal: '동사 세 그룹을 구분하고 ます형을 만든다.' },
    { id: 'ja-12', title: 'ます형의 과거와 부정', goal: 'ました, ません, ませんでした 로 정중하게 말한다.' },
    { id: 'ja-13', title: 'て형 만들기', goal: '동사 그룹마다 て형을 만든다.' },
    { id: 'ja-14', title: 'て형으로 말하기', goal: '~ています, ~てください, ~てもいいです 를 쓴다.' },
    { id: 'ja-15', title: '보통형', goal: '사전형, ない형, た형을 만들고 친구 사이 말투로 말한다.' },
    { id: 'ja-16', title: '~たい, ~たことがある', goal: '바람과 경험을 말한다.' },
  ],
  zh: [
    { id: 'zh-01', title: '병음 1: 성모와 운모', goal: '병음 글자가 어떤 소리인지 읽고, 한국어와 다른 소리 (zh, ch, sh, r, ü) 를 낸다.' },
    { id: 'zh-02', title: '병음 2: 성조와 성조 변화', goal: '네 성조와 경성을 듣고 구분하며, 3성 연속과 不·一 의 성조 변화를 안다.' },
    { id: 'zh-03', title: '인사와 자기소개', goal: '你好, 谢谢, 对不起 와 이름, 나라를 말하는 자기소개를 한다.' },
    { id: 'zh-04', title: '是 문장', goal: '「A是B」, 「A不是B」 를 만든다.' },
    { id: 'zh-05', title: '의문문: 吗와 의문사', goal: '吗, 什么, 谁, 哪儿 으로 묻는다.' },
    { id: 'zh-06', title: '숫자, 시간, 날짜', goal: '숫자를 읽고, 몇 시와 날짜, 요일을 말한다.' },
    { id: 'zh-07', title: '양사', goal: '个, 本, 张, 杯 같은 양사를 명사에 맞춰 쓴다.' },
    { id: 'zh-08', title: '有와 在', goal: '소유와 존재를 有 로, 위치를 在 로 말한다.' },
    { id: 'zh-09', title: '형용사 술어문', goal: '很 + 형용사 문장을 만들고 是 를 쓰지 않는 까닭을 안다.' },
    { id: 'zh-10', title: '동사 문장과 어순', goal: '주어 + 시간 + 장소 + 동사 + 목적어 어순으로 문장을 만든다.' },
    { id: 'zh-11', title: '조동사 想·要·会·能·可以', goal: '바람, 능력, 허락을 조동사로 구분해 말한다.' },
    { id: 'zh-12', title: '了로 완료 말하기', goal: '동사 뒤 了 와 문장 끝 了 를 구분해 쓴다.' },
    { id: 'zh-13', title: '过와 着', goal: '경험의 过 와 지속의 着 를 쓴다.' },
    { id: 'zh-14', title: '결과보어와 방향보어', goal: '完, 好, 到 와 来, 去 를 동사 뒤에 붙여 쓴다.' },
    { id: 'zh-15', title: '비교문: 比', goal: '「A比B + 형용사」 와 没有 비교를 만든다.' },
  ],
};

export function stagesOf(lang) {
  return CURRICULUM[lang] ?? [];
}

export function findStage(lang, id) {
  return stagesOf(lang).find((s) => s.id === id) ?? null;
}
