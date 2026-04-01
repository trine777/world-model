// 从 Coze 截图数据灌入世界模型
const BASE = "http://localhost:3001";

interface Node {
  id: string;
  type: "structure";
  structure_type: string;
  schema: Record<string, unknown>;
  meta: Record<string, unknown>;
}

interface Edge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: string;
}

// ── 分类节点 ──
const categories: Node[] = [
  { id: "cat_search", type: "structure", structure_type: "skill_category", schema: { name: "搜索", english: "Search" }, meta: {} },
  { id: "cat_social", type: "structure", structure_type: "skill_category", schema: { name: "社交媒体", english: "Social Media" }, meta: {} },
  { id: "cat_video", type: "structure", structure_type: "skill_category", schema: { name: "视频", english: "Video" }, meta: {} },
  { id: "cat_ecommerce", type: "structure", structure_type: "skill_category", schema: { name: "电商", english: "E-Commerce" }, meta: {} },
  { id: "cat_travel", type: "structure", structure_type: "skill_category", schema: { name: "旅游出行", english: "Travel" }, meta: {} },
  { id: "cat_knowledge", type: "structure", structure_type: "skill_category", schema: { name: "知识问答", english: "Knowledge" }, meta: {} },
  { id: "cat_news", type: "structure", structure_type: "skill_category", schema: { name: "新闻资讯", english: "News" }, meta: {} },
  { id: "cat_business", type: "structure", structure_type: "skill_category", schema: { name: "商务职场", english: "Business" }, meta: {} },
  { id: "cat_entertainment", type: "structure", structure_type: "skill_category", schema: { name: "影音娱乐", english: "Entertainment" }, meta: {} },
  { id: "cat_content", type: "structure", structure_type: "skill_category", schema: { name: "内容创作", english: "Content Creation" }, meta: {} },
  { id: "cat_finance", type: "structure", structure_type: "skill_category", schema: { name: "金融投资", english: "Finance" }, meta: {} },
  { id: "cat_design", type: "structure", structure_type: "skill_category", schema: { name: "设计", english: "Design" }, meta: {} },
  { id: "cat_research", type: "structure", structure_type: "skill_category", schema: { name: "学术研究", english: "Research" }, meta: {} },
  { id: "cat_tools", type: "structure", structure_type: "skill_category", schema: { name: "效率工具", english: "Productivity" }, meta: {} },
  { id: "cat_consulting", type: "structure", structure_type: "skill_category", schema: { name: "咨询分析", english: "Consulting" }, meta: {} },
  { id: "cat_dev", type: "structure", structure_type: "skill_category", schema: { name: "开发", english: "Development" }, meta: {} },
];

// ── 截图1: 平台 API 类 skill（收费） ──
const platformSkills: Node[] = [
  {
    id: "skill_bing_web_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "必应搜索", english: "Bing Web Search", provider: "Microsoft", pricing: "paid", capabilities: ["web_search", "snippet_extraction"] },
    meta: { region: "global" },
  },
  {
    id: "skill_google_web_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "Google搜索", english: "Google Web Search", provider: "Google", pricing: "paid", capabilities: ["web_search", "snippet_extraction"] },
    meta: { region: "global" },
  },
  {
    id: "skill_linkedin", type: "structure", structure_type: "coze_skill",
    schema: { name: "领英", english: "LinkedIn", provider: "Microsoft", pricing: "paid", capabilities: ["profile_search", "company_search", "job_search"] },
    meta: { region: "global" },
  },
  {
    id: "skill_tripadvisor", type: "structure", structure_type: "coze_skill",
    schema: { name: "TripAdvisor", english: "TripAdvisor", provider: "TripAdvisor", pricing: "paid", capabilities: ["hotel_search", "restaurant_search", "review_aggregation"] },
    meta: { region: "global" },
  },
  {
    id: "skill_google_maps", type: "structure", structure_type: "coze_skill",
    schema: { name: "Google地图", english: "Google Maps", provider: "Google", pricing: "paid", capabilities: ["geocoding", "place_search", "directions"] },
    meta: { region: "global" },
  },
  {
    id: "skill_toutiao_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "头条搜索", english: "Toutiao Search", provider: "ByteDance", pricing: "paid", capabilities: ["news_search", "article_search"] },
    meta: { region: "china" },
  },
  {
    id: "skill_bing_image_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "必应图片搜索", english: "Bing Image Search", provider: "Microsoft", pricing: "paid", capabilities: ["image_search", "visual_search"] },
    meta: { region: "global" },
  },
  {
    id: "skill_google_image_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "Google图片搜索", english: "Google Image Search", provider: "Google", pricing: "paid", capabilities: ["image_search", "reverse_image_search"] },
    meta: { region: "global" },
  },
  {
    id: "skill_amazon", type: "structure", structure_type: "coze_skill",
    schema: { name: "亚马逊", english: "Amazon", provider: "Amazon", pricing: "paid", capabilities: ["product_search", "price_comparison", "review_aggregation"] },
    meta: { region: "global" },
  },
  {
    id: "skill_brave_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "Brave搜索", english: "Brave Search", provider: "Brave", pricing: "paid", capabilities: ["web_search", "privacy_focused"] },
    meta: { region: "global" },
  },
  {
    id: "skill_douyin", type: "structure", structure_type: "coze_skill",
    schema: { name: "抖音", english: "Douyin", provider: "ByteDance", pricing: "paid", capabilities: ["video_search", "user_search", "trending"] },
    meta: { region: "china" },
  },
  {
    id: "skill_youtube", type: "structure", structure_type: "coze_skill",
    schema: { name: "YouTube", english: "YouTube", provider: "Google", pricing: "paid", capabilities: ["video_search", "transcript", "channel_search"] },
    meta: { region: "global" },
  },
  {
    id: "skill_xiaohongshu", type: "structure", structure_type: "coze_skill",
    schema: { name: "小红书", english: "Xiaohongshu", provider: "Xiaohongshu", pricing: "paid", capabilities: ["note_search", "product_recommendation", "trending"] },
    meta: { region: "china" },
  },
  {
    id: "skill_weibo", type: "structure", structure_type: "coze_skill",
    schema: { name: "微博", english: "Weibo", provider: "Sina", pricing: "paid", capabilities: ["post_search", "hot_search", "trending"] },
    meta: { region: "china" },
  },
  {
    id: "skill_zhihu", type: "structure", structure_type: "coze_skill",
    schema: { name: "知乎", english: "Zhihu", provider: "Zhihu", pricing: "paid", capabilities: ["question_search", "answer_search", "topic_search"] },
    meta: { region: "china" },
  },
  {
    id: "skill_bilibili", type: "structure", structure_type: "coze_skill",
    schema: { name: "哔哩哔哩", english: "Bilibili", provider: "Bilibili", pricing: "paid", capabilities: ["video_search", "danmaku", "trending"] },
    meta: { region: "china" },
  },
  {
    id: "skill_toutiao", type: "structure", structure_type: "coze_skill",
    schema: { name: "今日头条", english: "Toutiao", provider: "ByteDance", pricing: "paid", capabilities: ["news_feed", "article_search", "trending"] },
    meta: { region: "china" },
  },
  {
    id: "skill_douban", type: "structure", structure_type: "coze_skill",
    schema: { name: "豆瓣", english: "Douban", provider: "Douban", pricing: "paid", capabilities: ["movie_search", "book_search", "rating", "review"] },
    meta: { region: "china" },
  },
];

// ── 截图2: 近期热门 + 新品推荐（社区开发者 skill） ──
const communitySkills: Node[] = [
  {
    id: "skill_mckinsey_insight", type: "structure", structure_type: "coze_skill",
    schema: { name: "麦肯锡专业咨询洞察", english: "McKinsey Consulting Insight", provider: "博派AI", pricing: "free", capabilities: ["consulting", "business_analysis", "strategy"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_ai_accounting", type: "structure", structure_type: "coze_skill",
    schema: { name: "AI云记账", english: "AI Cloud Accounting", provider: "小遇", pricing: "free", capabilities: ["bookkeeping", "expense_tracking", "financial_report"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_xhs_copywriting", type: "structure", structure_type: "coze_skill",
    schema: { name: "小红书爆款文案生成", english: "XHS Viral Copywriting", provider: "SailX 工具研究所", pricing: "paid", price_cny: 3, price_unit: "月", capabilities: ["copywriting", "viral_content", "social_media"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_xhs_note_gen", type: "structure", structure_type: "coze_skill",
    schema: { name: "小红书笔记一键生成", english: "XHS Note Generator", provider: "用户4TKYKg", pricing: "paid", price_cny: 1, price_unit: "月", capabilities: ["note_generation", "content_creation"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_ihow_wechat", type: "structure", structure_type: "coze_skill",
    schema: { name: "iHow公众号全自动", english: "iHow WeChat Auto", provider: "一好iHow", pricing: "free", capabilities: ["wechat_publishing", "content_automation"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_news_collector", type: "structure", structure_type: "coze_skill",
    schema: { name: "资讯收集技能", english: "News Collection", provider: "热爱历史的豆子", pricing: "free", capabilities: ["news_aggregation", "content_curation"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_pubmed_search", type: "structure", structure_type: "coze_skill",
    schema: { name: "PubMed文献检索", english: "PubMed Literature Search", provider: "李孚博士", pricing: "paid", price_cny: 8, price_unit: "月", capabilities: ["academic_search", "paper_retrieval", "medical_literature"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_director_storyboard", type: "structure", structure_type: "coze_skill",
    schema: { name: "导演分镜助手V3", english: "Director Storyboard V3", provider: "RootUser_2120576114", pricing: "paid", price_cny: 58, price_unit: "月", capabilities: ["storyboard", "scene_planning", "shot_composition"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_threejs", type: "structure", structure_type: "coze_skill",
    schema: { name: "ThreeJS技能", english: "ThreeJS Skill", provider: "TheQuestion问题饼老师", pricing: "free", capabilities: ["3d_rendering", "webgl", "code_generation"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_super_analyst", type: "structure", structure_type: "coze_skill",
    schema: { name: "超级分析师", english: "Super Analyst", provider: "黄益贺", pricing: "free", capabilities: ["data_analysis", "report_generation", "business_intelligence"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_product_image_gen", type: "structure", structure_type: "coze_skill",
    schema: { name: "商品详情图生成", english: "Product Image Generator", provider: "水蜜桃绿茶", pricing: "free", capabilities: ["image_generation", "product_photography", "ecommerce_design"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_taobao_main_image", type: "structure", structure_type: "coze_skill",
    schema: { name: "淘宝电商主图设计", english: "Taobao Main Image Design", provider: "亿达老师", pricing: "paid", price_cny: 3, price_unit: "月", capabilities: ["ecommerce_design", "main_image", "taobao"] },
    meta: { section: "近期热门" },
  },
  {
    id: "skill_global_news_daily", type: "structure", structure_type: "coze_skill",
    schema: { name: "全球热点新闻日报生成", english: "Global News Daily", provider: "程序猿阿星", pricing: "free", capabilities: ["news_aggregation", "daily_report", "global_news"] },
    meta: { section: "新品推荐" },
  },
  {
    id: "skill_chanlun_stock", type: "structure", structure_type: "coze_skill",
    schema: { name: "缠论股票投资分析教育", english: "Chanlun Stock Analysis", provider: "RootUser_2119176537", pricing: "free", capabilities: ["stock_analysis", "technical_analysis", "education"] },
    meta: { section: "新品推荐" },
  },
  {
    id: "skill_etf_assistant", type: "structure", structure_type: "coze_skill",
    schema: { name: "ETF基金智能助手", english: "ETF Fund Assistant", provider: "smartian", pricing: "free", capabilities: ["etf_analysis", "fund_recommendation", "portfolio"] },
    meta: { section: "新品推荐" },
  },
];

// ── 边 ──
const edges: Edge[] = [
  // 平台 skill → 分类
  { id: "e01", from_node_id: "cat_search", to_node_id: "skill_bing_web_search", relation: "produces" },
  { id: "e02", from_node_id: "cat_search", to_node_id: "skill_google_web_search", relation: "produces" },
  { id: "e03", from_node_id: "cat_search", to_node_id: "skill_toutiao_search", relation: "produces" },
  { id: "e04", from_node_id: "cat_search", to_node_id: "skill_bing_image_search", relation: "produces" },
  { id: "e05", from_node_id: "cat_search", to_node_id: "skill_google_image_search", relation: "produces" },
  { id: "e06", from_node_id: "cat_search", to_node_id: "skill_brave_search", relation: "produces" },
  { id: "e07", from_node_id: "cat_business", to_node_id: "skill_linkedin", relation: "produces" },
  { id: "e08", from_node_id: "cat_travel", to_node_id: "skill_tripadvisor", relation: "produces" },
  { id: "e09", from_node_id: "cat_travel", to_node_id: "skill_google_maps", relation: "produces" },
  { id: "e10", from_node_id: "cat_ecommerce", to_node_id: "skill_amazon", relation: "produces" },
  { id: "e11", from_node_id: "cat_social", to_node_id: "skill_douyin", relation: "produces" },
  { id: "e12", from_node_id: "cat_social", to_node_id: "skill_xiaohongshu", relation: "produces" },
  { id: "e13", from_node_id: "cat_social", to_node_id: "skill_weibo", relation: "produces" },
  { id: "e14", from_node_id: "cat_video", to_node_id: "skill_youtube", relation: "produces" },
  { id: "e15", from_node_id: "cat_video", to_node_id: "skill_bilibili", relation: "produces" },
  { id: "e16", from_node_id: "cat_knowledge", to_node_id: "skill_zhihu", relation: "produces" },
  { id: "e17", from_node_id: "cat_news", to_node_id: "skill_toutiao", relation: "produces" },
  { id: "e18", from_node_id: "cat_entertainment", to_node_id: "skill_douban", relation: "produces" },
  // 社区 skill → 分类
  { id: "e30", from_node_id: "cat_consulting", to_node_id: "skill_mckinsey_insight", relation: "produces" },
  { id: "e31", from_node_id: "cat_tools", to_node_id: "skill_ai_accounting", relation: "produces" },
  { id: "e32", from_node_id: "cat_content", to_node_id: "skill_xhs_copywriting", relation: "produces" },
  { id: "e33", from_node_id: "cat_content", to_node_id: "skill_xhs_note_gen", relation: "produces" },
  { id: "e34", from_node_id: "cat_content", to_node_id: "skill_ihow_wechat", relation: "produces" },
  { id: "e35", from_node_id: "cat_news", to_node_id: "skill_news_collector", relation: "produces" },
  { id: "e36", from_node_id: "cat_research", to_node_id: "skill_pubmed_search", relation: "produces" },
  { id: "e37", from_node_id: "cat_design", to_node_id: "skill_director_storyboard", relation: "produces" },
  { id: "e38", from_node_id: "cat_dev", to_node_id: "skill_threejs", relation: "produces" },
  { id: "e39", from_node_id: "cat_consulting", to_node_id: "skill_super_analyst", relation: "produces" },
  { id: "e40", from_node_id: "cat_ecommerce", to_node_id: "skill_product_image_gen", relation: "produces" },
  { id: "e41", from_node_id: "cat_ecommerce", to_node_id: "skill_taobao_main_image", relation: "produces" },
  { id: "e42", from_node_id: "cat_news", to_node_id: "skill_global_news_daily", relation: "produces" },
  { id: "e43", from_node_id: "cat_finance", to_node_id: "skill_chanlun_stock", relation: "produces" },
  { id: "e44", from_node_id: "cat_finance", to_node_id: "skill_etf_assistant", relation: "produces" },
  // 竞品/关联关系
  { id: "e19", from_node_id: "skill_bing_web_search", to_node_id: "skill_google_web_search", relation: "cross_ref" },
  { id: "e20", from_node_id: "skill_bing_image_search", to_node_id: "skill_google_image_search", relation: "cross_ref" },
  { id: "e21", from_node_id: "skill_youtube", to_node_id: "skill_bilibili", relation: "cross_ref" },
  { id: "e22", from_node_id: "skill_douyin", to_node_id: "skill_xiaohongshu", relation: "cross_ref" },
  { id: "e23", from_node_id: "skill_toutiao_search", to_node_id: "skill_toutiao", relation: "depends_on" },
  { id: "e24", from_node_id: "skill_xhs_copywriting", to_node_id: "skill_xiaohongshu", relation: "references" },
  { id: "e25", from_node_id: "skill_xhs_note_gen", to_node_id: "skill_xiaohongshu", relation: "references" },
  { id: "e26", from_node_id: "skill_chanlun_stock", to_node_id: "skill_etf_assistant", relation: "cross_ref" },
  { id: "e27", from_node_id: "skill_news_collector", to_node_id: "skill_global_news_daily", relation: "cross_ref" },
  { id: "e28", from_node_id: "skill_product_image_gen", to_node_id: "skill_taobao_main_image", relation: "cross_ref" },
];

async function main() {
  const allNodes = [...categories, ...platformSkills, ...communitySkills];
  const body = JSON.stringify({ nodes: allNodes, edges });

  // 先删旧世界
  await fetch(`${BASE}/api/v1/world/coze_skills`, { method: "DELETE" });

  // 创建世界
  const createRes = await fetch(`${BASE}/api/v1/world`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: "coze_skills",
      meta: {
        name: "Coze 收费技能商店",
        description: "coze.cn 平台 skill 插件世界模型",
        source: "https://www.coze.cn/skills",
        snapshot_date: "2026-02-27",
      },
    }),
  });
  console.log("World created:", (await createRes.json() as any).domain);

  // 灌入数据
  const batchRes = await fetch(`${BASE}/api/v1/world/coze_skills/graph/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const result = await batchRes.json() as any;
  console.log(`Loaded: ${result.added_nodes} nodes, ${result.added_edges} edges`);
  if (result.errors?.length) {
    console.log("Errors:", result.errors);
  }

  // 验证
  const stateRes = await fetch(`${BASE}/api/v1/world/coze_skills/state`);
  const state = await stateRes.json() as any;
  console.log(`State: ${state.node_count} nodes, ${state.edge_count} edges`);
}

main().catch(console.error);
