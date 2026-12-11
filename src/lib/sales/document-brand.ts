export const MYM = {
  brand:"MYM",
  name:"محمد مقدم",
  nameEn:"MYM Studio",
  tagline:"مشاورهٔ هوش مصنوعی کاربردی",
  website:"mym.name",
  email:"mym@mym.name",
} as const;
export const DOC_THEME = {
  paper:"#FFFFFF",ink:"#10212E",body:"#293E4B",muted:"#506572",faint:"#5A6970",
  pine:"#0F3D63",pineSoft:"#F1F6FA",brass:"#B5853A",brassSoft:"#FFF4E2",
  bone:"#F7F3EC",sand:"#E7DECF",line:"#CEDCE2",lineSoft:"#ECF1F4",ok:"#246543",okSoft:"#E9F6EE",
} as const;
export function toFa(value:string|number) {
  return String(value).replace(/[0-9]/g, digit=>"۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}
