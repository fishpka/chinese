import { legacyWordRouteTargets } from './legacyRouteTargets.js';

// Reviewed against Chinese-teaching.txt. These labels are not new translations.
export const correctedTerms = {
  蛰: '惊蛰', 非常道: '道可道，非常道',
  史记: '鸿门宴', 在水一方: '蒹葭',
  按图索骥原: '按图索骥', 自以为: '自以为是', 怕引来河东狮吼: '河东狮吼',
  射一箭而中两雕: '一箭双雕', 最终只能徒劳无功: '螳臂挡车',
  共同面对未来的一切挑战: '永结同心', 上知府龙王图书: '欢欣鼓舞',
  永远属于你: '杜鹃花', 完美建筑: '泰姬玛哈陵', 结合: '瑜珈',
  水果之王: '榴梿', 鸽子通常: '鸽子', 你曾经去过游轮旅行吗: '游轮',
  在我的心头荡漾: '徐志摩', 观景台分: '台北101', 一日美人: '金针花',
  无人知是荔枝来: '荔枝', 国球: '棒球', 天灯又: '天灯',
  阳明山号称: '阳明山', 或是你也可: '语言交换', 床前明月光: '静夜思', 鸟: '鸟居',
};

// Only attested equivalences are consolidated. The first form is canonical.
export const variantGroups = [
  ['一帆风顺'], ['团圆'], ['庄子'],
  ['毕恭毕敬'], ['画饼充饥'], ['端午节'],
  ['难兄难弟'], ['风调雨顺'],
];

export const excludedTerms = {
  先跟大家说声新年快乐: '社群休假公告，没有独立词语教学',
  你不: '劳动节社群祝福，被截断为句子片段',
  学习中文的路上: '个人学习心得，没有独立词语解说',
  虽然还有很大的进步空间啦: '钢琴练习近况，没有独立词语教学',
  我喜欢骑着脚踏车: '个人生活叙事，不是独立词目',
  好书推荐: '书籍宣传，不是独立词语教学',
  旺卡里的台词说: '电影台词与新年祝福，不是独立词目',
  心情不好的时候: '生活近况句子，不是独立词目',
  人追踪了: '社群追踪里程碑公告，词目不完整',
  无论学生们的学习目标: '教师自我介绍，被截断为句子片段',
  还未如愿见着不朽: '歌词摘录，缺乏独立教学解说',
  答案会在今天晚上公布喔: '混合书籍推荐与谜语公告，需人工拆分后再索引',
  现代人讲求饮食健康与追求: '饮食生活句子，被截断为词目，需人工补充标题',
};

const sentencePrefix = /^(?:欢迎追踪|欢迎关注|欢迎关注|追踪人数|追踪人数|但是|所以|因此|然后|然后|先跟大家|我喜欢|我喜欢|你曾经|你曾经|无论学生|无论学生|或是你|答案会|答案会|心情不好|虽然还有)/u;
export function indexingReason({ term, legacyTerm, providedContent, baseSearchableText }) {
  if (excludedTerms[legacyTerm]) return excludedTerms[legacyTerm];
  if (sentencePrefix.test(term)) return '疑似叙事句子，等待人工审核';
  const description = providedContent.zh.description;
  if ([...description.matchAll(/\p{Script=Han}/gu)].length < 12) return '缺乏足够的原始中文教学内容';
  const normalized = (value) => value.replace(/\s+/gu, '');
  if (!normalized(baseSearchableText).includes(normalized(term))) return '候选词目未出现在原始资料';
  return '';
}

export function consolidateEntries(records) {
  const legacyAliasesByTarget = new Map();
  for (const [legacyTerm, target] of Object.entries(legacyWordRouteTargets)) {
    const aliases = legacyAliasesByTarget.get(target) || [];
    aliases.push(legacyTerm);
    legacyAliasesByTarget.set(target, aliases);
  }
  const accepted = records.filter((entry) => entry.indexable);
  const groups = new Map();
  for (const entry of accepted) {
    const variants = variantGroups.find((group) => group.includes(entry.term));
    const key = variants?.[0] || entry.term;
    const group = groups.get(key) || [];
    group.push(entry);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([canonicalTerm, members]) => {
    const chosen = members.find((entry) => entry.term === canonicalTerm) || members[0];
    const aliases = [...new Set([
      ...members.flatMap((entry) => [entry.term, entry.legacyTerm]),
      ...(legacyAliasesByTarget.get(canonicalTerm) || []),
    ])].filter((term) => term !== canonicalTerm);
    const variantSearchText = [...new Set(members.map((entry) => entry.searchableText))]
      .filter((text) => text !== chosen.searchableText);
    return {
      ...chosen, term: canonicalTerm, canonicalTerm, aliases, variantSearchText,
      editable: { ...chosen.editable, term: canonicalTerm },
      // Preserve the searchable original explanations and existing query behavior.
      searchableText: [chosen.searchableText, ...variantSearchText, canonicalTerm, ...aliases].join(' '),
    };
  });
}
