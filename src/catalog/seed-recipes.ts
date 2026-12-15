// Demo quantities in kg per standard portion. Review with the kitchen before production use.
// Keys match the stable IDs in CATALOG_DISHES; these are not inferred from array positions.
export const SEED_RECIPES: Record<string, readonly (readonly [name: string, qty: number])[]> = {
  '01937103-0000-7000-8000-000000000001': [
    ['Yến mạch', 0.06], ['Sữa hạnh nhân', 0.15], ['Việt quất', 0.04], ['Hạt chia', 0.01],
  ],
  '01937103-0000-7000-8000-000000000002': [
    ['Bánh mì nguyên cám', 0.08], ['Bơ', 0.06], ['Trứng gà', 0.06],
  ],
  '01937103-0000-7000-8000-000000000003': [
    ['Cá hồi', 0.15], ['Hạt diêm mạch', 0.06], ['Chanh dây', 0.03], ['Bơ', 0.03],
    ['Rau củ hỗn hợp', 0.1], ['Dầu ô liu', 0.005], ['Thảo mộc', 0.002],
  ],
  '01937103-0000-7000-8000-000000000004': [
    ['Ức gà', 0.18], ['Khoai lang', 0.15], ['Đậu que', 0.1], ['Thảo mộc', 0.002],
    ['Dầu ô liu', 0.005],
  ],
  '01937103-0000-7000-8000-000000000005': [
    ['Thăn bò', 0.18], ['Trứng gà', 0.06], ['Bông cải xanh', 0.12], ['Khoai tây', 0.1],
    ['Tiêu đen', 0.001], ['Dầu ô liu', 0.005],
  ],
  '01937103-0000-7000-8000-000000000006': [
    ['Tôm sú', 0.18], ['Rau chân vịt', 0.15], ['Đậu nành Nhật', 0.05], ['Chanh', 0.02],
    ['Sốt mè rang', 0.015], ['Thảo mộc', 0.002],
  ],
  '01937103-0000-7000-8000-000000000007': [
    ['Đậu hũ', 0.18], ['Nấm đông cô', 0.06], ['Bí đỏ', 0.08], ['Gạo lứt', 0.06],
    ['Cải thìa', 0.1], ['Dầu ô liu', 0.005],
  ],
  '01937103-0000-7000-8000-000000000008': [
    ['Ức gà', 0.16], ['Bơ đậu phộng', 0.015], ['Gạo lứt tím', 0.07], ['Cà chua bi', 0.1],
  ],
}
