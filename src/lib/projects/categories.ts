export const PROJECT_CATEGORIES = [
  {
    value: "apartment",
    label: "Chung cư",
    short: "CC",
    description: "Căn hộ, hành lang, khu dịch vụ",
  },
  {
    value: "factory",
    label: "Nhà máy",
    short: "NM",
    description: "Phân xưởng, tủ điện, động cơ",
  },
  {
    value: "living_house",
    label: "Nhà sinh hoạt",
    short: "NH",
    description: "Nhà ở, biệt thự, nhà vườn",
  },
  {
    value: "building",
    label: "Tòa nhà",
    short: "TN",
    description: "Cao ốc, trung tâm thương mại",
  },
  {
    value: "office",
    label: "Văn phòng",
    short: "VP",
    description: "Mặt bằng văn phòng, co-working",
  },
] as const;

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number]["value"];

export const PROJECT_CATEGORY_VALUES = PROJECT_CATEGORIES.map(
  (item) => item.value,
) as [ProjectCategory, ...ProjectCategory[]];

export function categoryLabel(value: string): string {
  return PROJECT_CATEGORIES.find((item) => item.value === value)?.label ?? "Khác";
}

export function categoryShort(value: string): string {
  return PROJECT_CATEGORIES.find((item) => item.value === value)?.short ?? "—";
}
