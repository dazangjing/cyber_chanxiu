/**
 * 仪轨动作细节
 *
 * 逐条取自《禅七仪规》原文（主要见二「众职事仪规」之
 * 「禅堂诸师行住坐卧日行仪规」与四「起七仪规」）。
 *
 * 写法约定：
 *   - 一步一条，只写「做什么」，不写「为什么」
 *   - 原文用「须」「不得」「万不能」的地方照旧——那是规矩的分量所在
 *   - 每条注明 aspect（分类），供界面分组；source 注明出处
 */

/** 动作细节表：unit id → 步骤 */
export const UNIT_STEPS: Record<string, Array<{
  text: string
  aspect?: 'posture' | 'hands' | 'feet' | 'objects' | 'direction' | 'sound' | 'gaze'
  source?: string
}>> = {
  // ── 行香 ──────────────────────────────────────────────
  'RIT.WALK_CIRCLE': [
    { text: '行如风，如风之行止无迹，不得回互盼顾。', aspect: 'posture', source: '二·（一）行香' },
    { text: '如穿袍子皆手抄弥陀印，万不能摆袖子；穿长褂亦不能抄手。', aspect: 'hands', source: '二·（一）行香' },
    { text: '须徐徐行步，轻轻摆手。', aspect: 'feet', source: '二·（一）行香' },
    { text: '行香摆手：左手向外摆三分，右手前后甩七分。', aspect: 'hands', source: '二·（一）行香' },
    { text: '一个跟一个，一步套一步，后面的看前面的脊缝。', aspect: 'direction', source: '二·（一）行香' },
    { text: '须顺圈子走，不得穿堂直过，不得逆圈子而行。', aspect: 'direction', source: '二·（一）行香' },
    { text: '进堂不问讯，不合掌，不得抄手而行，须两手垂直。', aspect: 'hands', source: '二·（一）行香' },
    { text: '不得东张西望，不得低头昂脑，不得掉头顾视，不得交头接耳。', aspect: 'gaze', source: '二·（一）行香' },
    { text: '必须将头靠衣领，端严整肃。', aspect: 'posture', source: '二·（一）行香' },
    { text: '行走与前人相距三块砖，不得踏前人脚跟。', aspect: 'feet', source: '二·（一）行香' },
  ],
  'RIT.WALK_CIRCLE_TWO': [
    { text: '走两个圈子，行如风，不得回互盼顾。', aspect: 'posture', source: '二·（一）行香' },
    { text: '轻轻摆手，左手向外摆三分，右手前后甩七分。', aspect: 'hands', source: '二·（一）行香' },
    { text: '须顺圈子走，不得穿堂直过。', aspect: 'direction', source: '二·（一）行香' },
    { text: '头靠衣领，端严整肃。', aspect: 'posture', source: '二·（一）行香' },
  ],

  // ── 坐香 ──────────────────────────────────────────────
  'LIF.SIT_ZAZEN': [
    { text: '坐香则盘腿，卧时则收腿，乃与办道正适其宜。', aspect: 'posture', source: '二·（三）卧睡' },
    { text: '大众师脱鞋盘腿坐，鞋头齐一块砖头缝，不收鞋。', aspect: 'objects', source: '五·午板香' },
    { text: '止静持合掌香板走草鞋圈子，走第三块砖，因周围皆圆，名草鞋圈子。', aspect: 'feet', source: '二·（七）监香要务' },
    { text: '如见有鞋放不整齐或超出止单边者，即将香板交左手，靠左，柄朝下，右手整理鞋子后，复归原手拿好。', aspect: 'objects', source: '二·（七）监香要务' },
    { text: '在坐香时，胸部不要太挺，气不要上提，也不要向下压，随其自然。', aspect: 'posture', source: '八·初七第一日开示' },
    { text: '把六根门头收摄起来，万念放下，单单的照顾话头。', aspect: 'gaze', source: '八·初七第一日开示' },
  ],

  // ── 止静 ──────────────────────────────────────────────
  'BRD.JING_CE': [
    { text: '香板交左手，靠左，柄朝下，柄垂下。', aspect: 'hands', source: '二·（七）监香要务' },
    { text: '跨左脚，右手整理鞋子，复归原手拿好。', aspect: 'hands', source: '二·（七）监香要务' },
    { text: '打香板须恰当打过就走，不得对面相望。', aspect: 'gaze', source: '二·（七）监香要务' },
    { text: '打香板不得故意报仇，不得打反手香板。', aspect: 'hands', source: '二·（七）监香要务' },
    { text: '不得打在衣领上，不得点在背上，不得打连两香板，不得打回头香板。', aspect: 'posture', source: '二·（七）监香要务' },
    { text: '不得打肩边骨头，亦不得伤耳。', aspect: 'sound', source: '二·（七）监香要务' },
    { text: '挨香板人不得翻眼睛，不得故意咳嗽，不得现相，不得现笑相。', aspect: 'gaze', source: '二·（七）监香要务' },
  ],

  // ── 养息 ──────────────────────────────────────────────
  'LIF.REST_YANGXI': [
    { text: '养息：放养息，止静后大众同坐养息。', aspect: 'posture', source: '七·禅七行香坐香时间表' },
    { text: '睡在外者放外架上，睡在里者放里架上，前归前，后归后，不得参差。', aspect: 'objects', source: '二·（三）' },
    { text: '鞋尖向佛凳，开被单摆枕头，概不宜作声。', aspect: 'objects', source: '二·（三）' },
    { text: '单上不得看文书、不得缝衣物、不得解包袱、不得交头接耳、不得叽咕讲话。', aspect: 'sound', source: '二·（三）' },
    { text: '不得有丝毫响动，不得盘腿单上坐。', aspect: 'posture', source: '二·（三）' },
  ],

  // ── 卧睡（吉祥卧） ────────────────────────────────────
  'LIF.SLEEP': [
    { text: '卧如弓，弓之弯曲者似不直。', aspect: 'posture', source: '二·（四）卧睡' },
    { text: '卧时皆右手枕头，左手搭膝，两腿相叠，不得掉举。', aspect: 'posture', source: '二·（四）卧睡' },
    { text: '不得仰睡——仰睡名修罗睡。', aspect: 'posture', source: '二·（四）卧睡' },
    { text: '不得左手枕头右手搭膝——此睡名畜牲睡。', aspect: 'posture', source: '二·（四）卧睡' },
    { text: '不得覆睡——覆睡名饿鬼睡。', aspect: 'posture', source: '二·（四）卧睡' },
    { text: '不得伸两脚睡——伸脚名死人睡。', aspect: 'posture', source: '二·（四）卧睡' },
    { text: '此皆不名吉祥卧；吉祥卧者，十方诸佛同卧，历代祖师同卧。', aspect: 'posture', source: '二·（四）卧睡' },
  ],

  // ── 住立 ──────────────────────────────────────────────
  'RIT.STAND': [
    { text: '住立时，两脚微分，双手垂放，不得摇动。', aspect: 'posture', source: '二·（二）住立' },
  ],
}
