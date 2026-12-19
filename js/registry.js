// ブロック・アイテムの定義（ここに足せば新要素を追加できる）
export const T = { // アトラスのタイル番号
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLE: 4, LOG_SIDE: 5, LOG_TOP: 6, LEAVES: 7,
  PLANKS: 8, SAND: 9, WATER: 10, COAL_ORE: 11, IRON_ORE: 12, DIAMOND_ORE: 13, BEDROCK: 14,
  TABLE_TOP: 15, TABLE_SIDE: 16, FURNACE_FRONT: 17, FURNACE_SIDE: 18, FURNACE_TOP: 19, GLASS: 20,
  FARMLAND: 21, WHEAT0: 22, WHEAT1: 23, WHEAT2: 24, WHEAT3: 25, TALL_GRASS: 26, WOOL: 27, OBSIDIAN: 28, TRAINING: 29,
  SNOW_TOP: 30, SNOW_SIDE: 31, ICE: 32, CACTUS_SIDE: 33, CACTUS_TOP: 34, SANDSTONE: 35, SANDSTONE_TOP: 36,
  BIRCH_SIDE: 37, BIRCH_TOP: 38, SPRUCE_LEAVES: 39, FLOWER_RED: 40, FLOWER_YELLOW: 41, FARMLAND_WET: 42,
  CARROT0: 43, CARROT1: 44, CARROT2: 45, CARROT3: 46, POTATO0: 47, POTATO1: 48, POTATO2: 49, POTATO3: 50,
};

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, LOG: 5, LEAVES: 6, PLANKS: 7, SAND: 8, WATER: 9,
  COAL_ORE: 10, IRON_ORE: 11, DIAMOND_ORE: 12, BEDROCK: 13, CRAFTING_TABLE: 14, FURNACE: 15, GLASS: 16,
  FARMLAND: 17, WHEAT0: 18, WHEAT1: 19, WHEAT2: 20, WHEAT3: 21, TALL_GRASS: 22, WOOL: 23, OBSIDIAN: 24, TRAINING: 25,
  SNOW_GRASS: 26, ICE: 27, CACTUS: 28, SANDSTONE: 29, BIRCH_LOG: 30, SPRUCE_LEAVES: 31, FLOWER_RED: 32, FLOWER_YELLOW: 33,
  FARMLAND_WET: 34, CARROT0: 35, CARROT1: 36, CARROT2: 37, CARROT3: 38, POTATO0: 39, POTATO1: 40, POTATO2: 41, POTATO3: 42,
};

export const BLOCKS = [];
function defBlock(id, key, o) {
  const tex = typeof o.tex === 'number' ? { top: o.tex, side: o.tex, bottom: o.tex } : o.tex;
  BLOCKS[id] = {
    id, key, name: o.name, tex,
    solid: o.solid !== false, transparent: !!o.transparent, liquid: !!o.liquid, cross: !!o.cross, height: o.height ?? 1,
    // 壊すのに必要な回数の倍率（1=適切な道具で2〜3回）。soft=素手でも適切扱い
    hardness: o.hardness ?? 1, tough: o.tough ?? 1, soft: !!o.soft, tool: o.tool ?? null, minTier: o.minTier ?? 0,
    drop: o.drop === undefined ? key : o.drop, color: o.color || '#888',
  };
}
defBlock(B.AIR, 'air', { name: '空気', tex: 0, solid: false, transparent: true, drop: null });
defBlock(B.GRASS, 'grass', { soft: true, name: '草ブロック', tex: { top: T.GRASS_TOP, side: T.GRASS_SIDE, bottom: T.DIRT }, hardness: 2.5, tool: 'shovel', drop: 'dirt', color: '#5fa83a' });
defBlock(B.DIRT, 'dirt', { soft: true, name: '土', tex: T.DIRT, hardness: 2.5, tool: 'shovel', color: '#8b5a2b' });
defBlock(B.STONE, 'stone', { name: '石', tex: T.STONE, hardness: 6, tool: 'pickaxe', minTier: 1, drop: 'cobble', color: '#7d7d7d' });
defBlock(B.COBBLE, 'cobble', { name: '丸石', tex: T.COBBLE, hardness: 7, tool: 'pickaxe', minTier: 1, color: '#6f6f6f' });
defBlock(B.LOG, 'log', { name: '原木', tex: { top: T.LOG_TOP, side: T.LOG_SIDE, bottom: T.LOG_TOP }, hardness: 5, tool: 'axe', color: '#6b4a22' });
defBlock(B.LEAVES, 'leaves', { soft: true, tough: 0.3, name: '葉', tex: T.LEAVES, transparent: true, hardness: 1, tool: 'axe', drop: 'leaves_drop', color: '#3d8a2a' });
defBlock(B.PLANKS, 'planks', { name: '木材', tex: T.PLANKS, hardness: 5, tool: 'axe', color: '#b8894a' });
defBlock(B.SAND, 'sand', { soft: true, name: '砂', tex: T.SAND, hardness: 2.5, tool: 'shovel', color: '#e0d38f' });
defBlock(B.WATER, 'water', { name: '水', tex: T.WATER, solid: false, transparent: true, liquid: true, drop: null, color: '#3a6fd8' });
defBlock(B.COAL_ORE, 'coal_ore', { name: '石炭鉱石', tex: T.COAL_ORE, hardness: 8, tool: 'pickaxe', minTier: 1, drop: 'coal', color: '#555' });
defBlock(B.IRON_ORE, 'iron_ore', { name: '鉄鉱石', tex: T.IRON_ORE, hardness: 10, tool: 'pickaxe', minTier: 1, drop: 'raw_iron', color: '#a08060' });
defBlock(B.DIAMOND_ORE, 'diamond_ore', { name: 'ダイヤ鉱石', tex: T.DIAMOND_ORE, hardness: 12, tool: 'pickaxe', minTier: 3, drop: 'diamond', color: '#5ff0e8' });
defBlock(B.BEDROCK, 'bedrock', { name: '岩盤', tex: T.BEDROCK, hardness: Infinity, drop: null, color: '#333' });
defBlock(B.CRAFTING_TABLE, 'crafting_table', { name: '作業台', tex: { top: T.TABLE_TOP, side: T.TABLE_SIDE, bottom: T.PLANKS }, hardness: 5, tool: 'axe', color: '#a0703a' });
defBlock(B.FURNACE, 'furnace', { name: 'かまど', tex: { top: T.FURNACE_TOP, side: T.FURNACE_SIDE, bottom: T.FURNACE_TOP, front: T.FURNACE_FRONT }, hardness: 8, tool: 'pickaxe', minTier: 1, color: '#666' });
defBlock(B.GLASS, 'glass', { soft: true, name: 'ガラス', tex: T.GLASS, transparent: true, hardness: 1.5, drop: null, color: '#cfefff' });
defBlock(B.FARMLAND, 'farmland', { soft: true, name: '畑', tex: { top: T.FARMLAND, side: T.DIRT, bottom: T.DIRT }, hardness: 2.5, tool: 'shovel', drop: 'dirt', color: '#5a3a1a', height: 0.94 });
const crop = { solid: false, transparent: true, cross: true, hardness: 0.1, tough: 0.1, soft: true, color: '#c8b040' };
defBlock(B.WHEAT0, 'wheat0', { ...crop, name: '小麦(芽)', tex: T.WHEAT0, drop: 'wheat_seeds' });
defBlock(B.WHEAT1, 'wheat1', { ...crop, name: '小麦(成長中)', tex: T.WHEAT1, drop: 'wheat_seeds' });
defBlock(B.WHEAT2, 'wheat2', { ...crop, name: '小麦(成長中)', tex: T.WHEAT2, drop: 'wheat_seeds' });
defBlock(B.WHEAT3, 'wheat3', { ...crop, name: '小麦(実り)', tex: T.WHEAT3, drop: 'wheat_ripe' });
defBlock(B.TALL_GRASS, 'tall_grass', { ...crop, name: '草', tex: T.TALL_GRASS, drop: 'grass_drop', color: '#5fa83a' });
defBlock(B.WOOL, 'wool', { soft: true, name: '羊毛', tex: T.WOOL, hardness: 1.5, color: '#f0f0f0' });
defBlock(B.OBSIDIAN, 'obsidian', { name: '黒曜石', tex: T.OBSIDIAN, hardness: 50, tough: 2, tool: 'pickaxe', minTier: 3, color: '#1a1028' });
defBlock(B.TRAINING, 'training_stone', { name: '修練の石碑', tex: T.TRAINING, hardness: Infinity, drop: null, color: '#4a4a6a' });
defBlock(B.SNOW_GRASS, 'snow_grass', { soft: true, name: '雪の草ブロック', tex: { top: T.SNOW_TOP, side: T.SNOW_SIDE, bottom: T.DIRT }, tool: 'shovel', drop: 'dirt', color: '#f0f4ff' });
defBlock(B.ICE, 'ice', { soft: true, name: '氷', tex: T.ICE, transparent: true, tool: 'pickaxe', drop: null, color: '#a0d0ff' });
defBlock(B.CACTUS, 'cactus', { name: 'サボテン', tex: { top: T.CACTUS_TOP, side: T.CACTUS_SIDE, bottom: T.CACTUS_TOP }, soft: true, tough: 0.5, color: '#3a8a3a' });
defBlock(B.SANDSTONE, 'sandstone', { name: '砂岩', tex: { top: T.SANDSTONE_TOP, side: T.SANDSTONE, bottom: T.SANDSTONE_TOP }, tool: 'pickaxe', minTier: 1, color: '#d8c890' });
defBlock(B.BIRCH_LOG, 'birch_log', { name: 'シラカバの原木', tex: { top: T.BIRCH_TOP, side: T.BIRCH_SIDE, bottom: T.BIRCH_TOP }, tool: 'axe', color: '#e8e8e0' });
defBlock(B.SPRUCE_LEAVES, 'spruce_leaves', { soft: true, tough: 0.3, name: 'トウヒの葉', tex: T.SPRUCE_LEAVES, transparent: true, tool: 'axe', drop: 'leaves_drop', color: '#2a5a3a' });
defBlock(B.FLOWER_RED, 'flower_red', { ...crop, name: '赤い花', tex: T.FLOWER_RED, drop: 'flower_red', color: '#e03030' });
defBlock(B.FLOWER_YELLOW, 'flower_yellow', { ...crop, name: '黄色い花', tex: T.FLOWER_YELLOW, drop: 'flower_yellow', color: '#f0d020' });
defBlock(B.FARMLAND_WET, 'farmland_wet', { soft: true, name: '畑（湿った）', tex: { top: T.FARMLAND_WET, side: T.DIRT, bottom: T.DIRT }, tool: 'shovel', drop: 'dirt', color: '#3a2410', height: 0.94 });
defBlock(B.CARROT0, 'carrot0', { ...crop, name: 'ニンジン(芽)', tex: T.CARROT0, drop: 'carrot' });
defBlock(B.CARROT1, 'carrot1', { ...crop, name: 'ニンジン(成長中)', tex: T.CARROT1, drop: 'carrot' });
defBlock(B.CARROT2, 'carrot2', { ...crop, name: 'ニンジン(成長中)', tex: T.CARROT2, drop: 'carrot' });
defBlock(B.CARROT3, 'carrot3', { ...crop, name: 'ニンジン(実り)', tex: T.CARROT3, drop: 'carrot_ripe' });
defBlock(B.POTATO0, 'potato0', { ...crop, name: 'ジャガイモ(芽)', tex: T.POTATO0, drop: 'potato' });
defBlock(B.POTATO1, 'potato1', { ...crop, name: 'ジャガイモ(成長中)', tex: T.POTATO1, drop: 'potato' });
defBlock(B.POTATO2, 'potato2', { ...crop, name: 'ジャガイモ(成長中)', tex: T.POTATO2, drop: 'potato' });
defBlock(B.POTATO3, 'potato3', { ...crop, name: 'ジャガイモ(実り)', tex: T.POTATO3, drop: 'potato_ripe' });
// 作物の成長段階（最後が実り）
export const CROPS = [
  [B.WHEAT0, B.WHEAT1, B.WHEAT2, B.WHEAT3],
  [B.CARROT0, B.CARROT1, B.CARROT2, B.CARROT3],
  [B.POTATO0, B.POTATO1, B.POTATO2, B.POTATO3],
];
export const CROP_STAGES = CROPS.flat();
export const RIPE = new Set(CROPS.map(c => c[c.length - 1]));
export const isFarmland = id => id === B.FARMLAND || id === B.FARMLAND_WET;
export function nextStage(id) { for (const c of CROPS) { const i = c.indexOf(id); if (i >= 0 && i < c.length - 1) return c[i + 1]; } return null; }

// ---- アイテム ----
// kind: block / tool / material / food
export const ITEMS = {};
const TIER = { wood: 1, stone: 2, iron: 3, diamond: 4 };
export const TIER_COLOR = { wood: '#a0773c', stone: '#8a8a8a', iron: '#e6e6e6', diamond: '#4fe3d8' };
const TIER_NAME = { wood: '木の', stone: '石の', iron: '鉄の', diamond: 'ダイヤの' };
const TIER_STAT = {
  wood: { mine: 2, dur: 60 }, stone: { mine: 4, dur: 130 }, iron: { mine: 6, dur: 250 }, diamond: { mine: 8, dur: 1500 },
};
const TOOL_ATTACK = { sword: 3, axe: 2, pickaxe: 1, shovel: 0.5, hoe: 0.5 };
const TOOL_KNOCK = { sword: 6, axe: 7.5, pickaxe: 4.5, shovel: 4, hoe: 3.5 }; // ノックバックの強さ
const TOOL_NAME = { sword: '剣', axe: 'オノ', pickaxe: 'ツルハシ', shovel: 'シャベル', hoe: 'クワ' };

for (const b of BLOCKS) {
  if (!b || ['air', 'water', 'bedrock', 'grass', 'leaves', 'farmland', 'training_stone', 'wheat0', 'wheat1', 'wheat2', 'wheat3', 'tall_grass', 'snow_grass', 'ice', 'farmland_wet', 'flower_red', 'flower_yellow', 'carrot0', 'carrot1', 'carrot2', 'carrot3', 'potato0', 'potato1', 'potato2', 'potato3'].includes(b.key)) continue;
  ITEMS[b.key] = { id: b.key, name: b.name, kind: 'block', block: b.id, stack: 64 };
}
for (const tier of Object.keys(TIER)) {
  for (const type of Object.keys(TOOL_NAME)) {
    const id = `${tier}_${type}`;
    ITEMS[id] = {
      id, name: TIER_NAME[tier] + TOOL_NAME[type], kind: 'tool', stack: 1, tier,
      tool: {
        type, tier: TIER[tier], mine: TIER_STAT[tier].mine,
        attack: TOOL_ATTACK[type] + TIER[tier], durability: TIER_STAT[tier].dur, knock: TOOL_KNOCK[type] + TIER[tier] * 0.5,
        length: type === 'sword' ? 0.7 : 0.55,
      },
    };
  }
}
ITEMS.shield = { id: 'shield', name: '盾', kind: 'tool', stack: 1, tool: { type: 'shield', tier: 0, mine: 1, attack: 1, durability: 300, length: 0.2, knock: 9 } };
const mat = (id, name, color, extra = {}) => { ITEMS[id] = { id, name, kind: 'material', stack: 64, color, ...extra }; };
ITEMS.shears = { id: 'shears', name: 'ハサミ', kind: 'tool', stack: 1, tool: { type: 'shears', tier: 0, mine: 1, attack: 1, durability: 200, length: 0.15, knock: 2 } };
ITEMS.fishing_rod = { id: 'fishing_rod', name: '釣りざお', kind: 'tool', stack: 1, tool: { type: 'rod', tier: 0, mine: 1, attack: 1, durability: 80, length: 0.9, knock: 3 } };
mat('stick', '棒', '#6b4a22');
mat('dragon_eye', '竜の瞳', '#ff3060', { desc: '夜のゾンビ・スケルトンがまれに落とす。竜の鍵の材料' });
ITEMS.dragon_key = { id: 'dragon_key', name: '竜の鍵', kind: 'material', stack: 1, color: '#c040ff', use: 'arena', desc: '手に持って「使う」と竜の浮島へ。黒曜石6・ダイヤ2・竜の瞳で作る' };
mat('dragon_scale', '竜のうろこ', '#7a50c0');
mat('string', '糸', '#eeeeee');
mat('bone', '骨', '#e8e4d0');
mat('arrow', '矢', '#9a7a50');
mat('leather', '革', '#8a5a30');
mat('wheat_seeds', '小麦の種', '#7ab040', { plant: B.WHEAT0 });
mat('wheat', '小麦', '#d8c050');
mat('bone_meal', '骨粉', '#f4f4f0', { fertilizer: true, desc: '作物に使うと一気に育つ' });
ITEMS.flower_red = { id: 'flower_red', name: '赤い花', kind: 'block', block: B.FLOWER_RED, stack: 64 };
ITEMS.flower_yellow = { id: 'flower_yellow', name: '黄色い花', kind: 'block', block: B.FLOWER_YELLOW, stack: 64 };
ITEMS.bucket = { id: 'bucket', name: 'バケツ', kind: 'material', stack: 16, color: '#cccccc', use: 'bucket' };
ITEMS.water_bucket = { id: 'water_bucket', name: '水入りバケツ', kind: 'material', stack: 1, color: '#3a6fd8', use: 'water' };
mat('coal', '石炭', '#222222');
mat('raw_iron', '鉄の原石', '#c89a70');
mat('iron_ingot', '鉄インゴット', '#e6e6e6');
mat('diamond', 'ダイヤモンド', '#5ff0e8');
ITEMS.raw_meat = { id: 'raw_meat', name: '生の豚肉', kind: 'food', stack: 64, food: 3, color: '#e07070' };
ITEMS.cooked_meat = { id: 'cooked_meat', name: '焼き豚', kind: 'food', stack: 64, food: 8, color: '#8a4a20' };
const food = (id, name, n, color) => { ITEMS[id] = { id, name, kind: 'food', stack: 64, food: n, color }; };
food('raw_beef', '生の牛肉', 3, '#d05050'); food('steak', 'ステーキ', 8, '#7a3a18');
food('raw_mutton', '生の羊肉', 2, '#e06a6a'); food('cooked_mutton', '焼き羊肉', 6, '#8a4a28');
food('raw_fish', '生魚', 2, '#7aa0c0'); food('cooked_fish', '焼き魚', 5, '#c09060');
food('bread', 'パン', 5, '#c8903a');
food('carrot', 'ニンジン', 3, '#f08020'); ITEMS.carrot.plant = B.CARROT0;
food('potato', 'ジャガイモ', 1, '#c8a050'); ITEMS.potato.plant = B.POTATO0;
food('baked_potato', 'ベイクドポテト', 5, '#a87030');
ITEMS.apple = { id: 'apple', name: 'リンゴ', kind: 'food', stack: 64, food: 4, color: '#d82020' };

// 道具ランクごとの1回あたりの削り量（適切な道具のとき）：木3回・石3回(強振りで2回)・鉄2回・ダイヤ1回
export const TIER_RATE = { 1: 1 / 3, 2: 0.4, 3: 0.5, 4: 1 };
export const TIER_LABEL = { 1: '木', 2: '石', 3: '鉄', 4: 'ダイヤ' };

// 素手
export const HAND_TOOL = { type: 'hand', tier: 0, mine: 1, attack: 1, length: 0.08, knock: 3 };
export function toolOf(stack) {
  const it = stack && ITEMS[stack.id];
  return it && it.tool ? it.tool : HAND_TOOL;
}
export function maxStack(id) { return ITEMS[id]?.stack ?? 64; }
export function makeStack(id, count = 1) {
  const it = ITEMS[id];
  if (!it) return null;
  const s = { id, count };
  if (it.tool) s.dur = it.tool.durability;
  return s;
}

// ブロックを壊したときのドロップ [[id, 個数], ...]（ツールの種類・ランクで判定）
export function blockDrops(block, tool) {
  if (!block.drop) return [];
  if (block.minTier > 0 && !(tool.type === block.tool && tool.tier >= block.minTier)) return [];
  const r = Math.random();
  switch (block.drop) {
    case 'grass_drop': return r < 0.15 ? [['wheat_seeds', 1]] : [];
    case 'leaves_drop': return r < 0.06 ? [['apple', 1]] : r < 0.2 ? [['stick', 1]] : [];
    case 'wheat_ripe': return [['wheat', 1], ['wheat_seeds', 1 + Math.floor(r * 3)]];
    case 'carrot_ripe': return [['carrot', 2 + Math.floor(r * 3)]];
    case 'potato_ripe': return [['potato', 2 + Math.floor(r * 3)]];
    default: return [[block.drop, 1]];
  }
}
