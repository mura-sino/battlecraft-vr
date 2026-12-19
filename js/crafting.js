// クラフトレシピ。station: null=どこでも / 'table'=作業台の近く / 'furnace'=かまどの近く
export const RECIPES = [];
const shaped = (out, n, shape, keys, station = null) => RECIPES.push({ out, n, shape, keys, station });
const shapeless = (out, n, items, station = null) => RECIPES.push({ out, n, items, station });

shapeless('planks', 4, { log: 1 });
shapeless('planks', 4, { birch_log: 1 });
shaped('sandstone', 1, ['SS', 'SS'], { S: 'sand' });
shapeless('bone_meal', 3, { bone: 1 });
shaped('bucket', 1, ['I I', ' I '], { I: 'iron_ingot' }, 'table');
shapeless('baked_potato', 1, { potato: 1, coal: 1 }, 'furnace');
shaped('stick', 4, ['P', 'P'], { P: 'planks' });
shaped('crafting_table', 1, ['PP', 'PP'], { P: 'planks' });
const MAT = { wood: 'planks', stone: 'cobble', iron: 'iron_ingot', diamond: 'diamond' };
for (const [tier, m] of Object.entries(MAT)) {
  shaped(`${tier}_pickaxe`, 1, ['XXX', ' S ', ' S '], { X: m, S: 'stick' }, 'table');
  shaped(`${tier}_axe`, 1, ['XX', 'XS', ' S'], { X: m, S: 'stick' }, 'table');
  shaped(`${tier}_sword`, 1, ['X', 'X', 'S'], { X: m, S: 'stick' }, 'table');
  shaped(`${tier}_shovel`, 1, ['X', 'S', 'S'], { X: m, S: 'stick' }, 'table');
  shaped(`${tier}_hoe`, 1, ['XX', ' S', ' S'], { X: m, S: 'stick' }, 'table');
}
shaped('shield', 1, ['PIP', 'PPP', ' P '], { P: 'planks', I: 'iron_ingot' }, 'table');
shaped('furnace', 1, ['CCC', 'C C', 'CCC'], { C: 'cobble' }, 'table');
shapeless('iron_ingot', 1, { raw_iron: 1, coal: 1 }, 'furnace');
shapeless('cooked_meat', 1, { raw_meat: 1, coal: 1 }, 'furnace');
shapeless('steak', 1, { raw_beef: 1, coal: 1 }, 'furnace');
shapeless('cooked_mutton', 1, { raw_mutton: 1, coal: 1 }, 'furnace');
shapeless('cooked_fish', 1, { raw_fish: 1, coal: 1 }, 'furnace');
shaped('bread', 1, ['WWW'], { W: 'wheat' });
shaped('shears', 1, [' I', 'I '], { I: 'iron_ingot' });
shapeless('string', 4, { wool: 1 });
shaped('dragon_key', 1, ['ODO', 'OEO', 'ODO'], { O: 'obsidian', D: 'diamond', E: 'dragon_eye' }, 'table');
shaped('wool', 1, ['SS', 'SS'], { S: 'string' });
shaped('fishing_rod', 1, ['  S', ' SR', 'S R'], { S: 'stick', R: 'string' }, 'table');
shapeless('glass', 1, { sand: 1, coal: 1 }, 'furnace');

export const STATION_NAME = { table: '作業台', furnace: 'かまど' };

// レシピに必要な素材の合計
export function ingredients(r) {
  if (r.items) return { ...r.items };
  const need = {};
  for (const row of r.shape) for (const ch of row) if (ch !== ' ') need[r.keys[ch]] = (need[r.keys[ch]] || 0) + 1;
  return need;
}

// グリッド(size x size の id|null 配列)に合うレシピを探す
export function matchGrid(grid, size, stations) {
  const cells = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (grid[y * size + x]) cells.push([x, y]);
  if (!cells.length) return null;
  const minX = Math.min(...cells.map(c => c[0])), maxX = Math.max(...cells.map(c => c[0]));
  const minY = Math.min(...cells.map(c => c[1])), maxY = Math.max(...cells.map(c => c[1]));
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const at = (x, y) => grid[(minY + y) * size + minX + x]?.id || null;
  for (const r of RECIPES) {
    if (r.station && !stations[r.station]) continue;
    if (r.items) {
      const need = { ...r.items };
      let ok = true;
      for (const [x, y] of cells) { const id = grid[y * size + x].id; if (!need[id]) { ok = false; break; } need[id]--; }
      if (ok && Object.values(need).every(v => v === 0)) return r;
      continue;
    }
    if (r.shape.length !== h || r.shape[0].length !== w) continue;
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < h && ok; y++) for (let x = 0; x < w && ok; x++) {
        const ch = r.shape[y][mirror ? w - 1 - x : x];
        const want = ch === ' ' ? null : r.keys[ch];
        if (want !== at(x, y)) ok = false;
      }
      if (ok) return r;
    }
  }
  return null;
}
