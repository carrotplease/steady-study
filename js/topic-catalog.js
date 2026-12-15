/**
 * Editable starter taxonomy for the six civil-service aptitude modules.
 * It is a practical starting outline, not an official or exhaustive syllabus.
 */
export const TOPIC_CATALOG = [
  {
    moduleId: 'data-analysis',
    categories: [
      { id: 'da-growth', name: '增长量与增长率', children: ['现期量与基期量', '增长量计算', '增长率计算', '年均增长与间隔增长'] },
      { id: 'da-share', name: '比重', children: ['现期比重', '基期比重', '比重变化', '比重与增长率比较'] },
      { id: 'da-average', name: '平均数', children: ['现期平均数', '基期平均数', '平均数增长量', '平均数增长率'] },
      { id: 'da-multiple', name: '倍数与倍数关系', children: ['现期倍数', '基期倍数', '倍数变化'] },
      { id: 'da-comprehensive', name: '综合分析', children: ['文字材料', '表格材料', '图形材料', '混合材料'] }
    ]
  },
  {
    moduleId: 'quantitative',
    categories: [
      { id: 'qr-engineering', name: '工程问题', children: ['工作效率与工作总量', '赋值法', '合作完工', '交替工作'] },
      { id: 'qr-difference', name: '和差倍比', children: ['和差问题', '和倍问题', '差倍问题', '比例分配'] },
      { id: 'qr-travel', name: '行程问题', children: ['相遇问题', '追及问题', '流水行船', '往返与环形运动'] },
      { id: 'qr-counting', name: '排列组合与概率', children: ['排列', '组合', '分步与分类', '基础概率'] },
      { id: 'qr-profit', name: '经济利润', children: ['利润与折扣', '售价成本', '分段计价'] },
      { id: 'qr-other', name: '其他数量关系', children: ['年龄问题', '容斥问题', '浓度问题', '日期与周期'] }
    ]
  },
  {
    moduleId: 'verbal',
    categories: [
      { id: 'vb-cloze', name: '逻辑填空', children: ['成语辨析', '实词辨析', '虚词辨析', '语境分析'] },
      { id: 'vb-reading', name: '片段阅读', children: ['中心理解', '细节判断', '标题填入', '推断下文'] },
      { id: 'vb-sentence', name: '语句表达', children: ['语句排序', '语句衔接', '语句填入'] },
      { id: 'vb-article', name: '文章阅读', children: ['主旨概括', '细节查找', '综合理解'] }
    ]
  },
  {
    moduleId: 'logic',
    categories: [
      { id: 'lg-graphic', name: '图形推理', children: ['位置规律', '样式规律', '数量规律', '属性规律', '空间重构'] },
      { id: 'lg-definition', name: '定义判断', children: ['单定义', '多定义', '关键信息识别'] },
      { id: 'lg-analogy', name: '类比推理', children: ['逻辑关系', '言语关系', '经验常识关系'] },
      { id: 'lg-logic', name: '逻辑判断', children: ['翻译推理', '真假推理', '加强与削弱', '前提与假设', '日常结论'] }
    ]
  },
  {
    moduleId: 'politics',
    categories: [
      { id: 'pt-marx', name: '马克思主义基本原理', children: ['唯物论', '辩证法', '认识论', '唯物史观'] },
      { id: 'pt-theory', name: '习近平新时代中国特色社会主义思想', children: ['核心要义', '发展理念', '经济建设', '文化与社会建设'] },
      { id: 'pt-history', name: '党史与党建', children: ['党史重要节点', '党章党规', '党的组织制度', '纪律建设'] },
      { id: 'pt-current', name: '时事政治', children: ['国内时政', '国际时政', '重要会议与文件'] }
    ]
  },
  {
    moduleId: 'general-knowledge',
    categories: [
      { id: 'gk-law', name: '法律常识', children: ['宪法', '民法典', '行政法', '刑法与程序法'] },
      { id: 'gk-economy', name: '经济常识', children: ['宏观经济', '市场经济', '财政与货币'] },
      { id: 'gk-tech', name: '科技常识', children: ['物理与化学', '生命科学', '信息技术', '航天与工程'] },
      { id: 'gk-humanities', name: '人文历史', children: ['中国历史', '文学常识', '传统文化', '艺术常识'] },
      { id: 'gk-geography', name: '地理与国情', children: ['自然地理', '中国地理', '资源与环境'] }
    ]
  }
];

export function flattenTopicCatalog(makeId) {
  const rows = [];
  for (const group of TOPIC_CATALOG) {
    group.categories.forEach((category, categoryIndex) => {
      const categoryId = `topic_${category.id}`;
      rows.push({
        id: categoryId,
        moduleId: group.moduleId,
        parentId: null,
        level: 2,
        name: category.name,
        active: true,
        isDefault: true,
        sortOrder: categoryIndex
      });
      category.children.forEach((name, childIndex) => {
        rows.push({
          id: `topic_${category.id}_${childIndex + 1}`,
          moduleId: group.moduleId,
          parentId: categoryId,
          level: 3,
          name,
          active: true,
          isDefault: true,
          sortOrder: childIndex
        });
      });
    });
  }
  return rows;
}
