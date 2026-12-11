import type { Locale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { ContractBody, Option, ProposalBody } from "./types";

export const services = {
  growth: {label:"استراتژی رشد",steps:"هفتهٔ اول هدف رشد، محدودیت‌ها و مبنای سنجش را روشن می‌کنیم. هفتهٔ دوم گزینه‌ها و آزمایش‌های کم‌هزینه را اولویت‌بندی می‌کنیم.",output:"نقشهٔ رشد، معیارهای سنجش و برنامهٔ آزمایش نخست"},
  business: {label:"بازطراحی مدل کسب‌وکار",steps:"ابتدا مسیر ارزش و درآمد را ترسیم می‌کنیم. سپس فرضیه‌های مدل پیشنهادی را با شواهد مشتری و یک آزمایش کوچک می‌سنجیم.",output:"بوم مدل پیشنهادی، فهرست فرضیه‌ها و طرح اعتبارسنجی"},
  brand: {label:"برند و بازاریابی",steps:"پیام‌ها، مخاطبان و کانال‌های فعلی را مرور می‌کنیم. سپس نمونهٔ پیام و مسیر جذب را برای ارزیابی تیم آماده می‌کنیم.",output:"راهنمای پیام، نقشهٔ کانال‌ها و معیارهای آزمایش"},
  operations: {label:"ساختار و فرایند",steps:"گلوگاه کار و زمان انجام آن را اندازه می‌گیریم. بعد فرایند و مسئولیت‌ها را بازطراحی می‌کنیم و یک مرحله را به‌صورت آزمایشی اجرا می‌کنیم.",output:"نقشهٔ فرایند، مسئولیت‌ها و برنامهٔ پایلوت"},
  sales: {label:"فروش و توسعهٔ بازار",steps:"ابتدا مراحل فروش و داده‌های موردنیاز را روشن می‌کنیم. سپس بخش مشتری و اقدام پیگیری را برای آزمایش در یک گروه کوچک انتخاب می‌کنیم.",output:"قیف فروش، تعریف بخش مشتریان و برنامهٔ پیگیری"},
} as const;

export const option = (index:number,locale:Locale="fa"):Option=>({
  id:"package-"+(index+1),name:translate(locale,["ارزیابی و طراحی","طراحی و اجرای آزمایشی","همراهی در اجرا"][index]),
  price:0,features:[],durationNote:translate(locale,"با توافق طرفین"),paymentNote:translate(locale,"طبق برنامهٔ پرداخت مورد توافق"),
});
export function proposalTemplate(key?:string,locale:Locale="fa"): ProposalBody {
  const t=(value:string,...values:string[])=>translate(locale,value,...values);
  const preset=services[key as keyof typeof services];
  const service=preset ? {label:t(preset.label),steps:t(preset.steps),output:t(preset.output)} : undefined;
  const options=[option(0,locale),option(1,locale)];
  if (service) {
    options[0].features=[t("جلسهٔ شناخت و مرور وضع موجود"),t("تعیین معیار موفقیت و طرح اجرا")];
    options[1].features=[...options[0].features,t("اجرای آزمایشی در دامنهٔ توافق‌شده"),t("جلسهٔ مرور و تحویل مستندات")];
    options[0].durationNote=t("حدود دو هفته، پس از شروع همکاری");
    options[1].durationNote=t("حدود چهار هفته، پس از شروع همکاری");
  }
  return {
    locale,service:service?.label||"",
    intro:service?t("برای {0} یک مسئلهٔ قابل‌اندازه‌گیری انتخاب می‌کنیم و مسیر اجرا را با شما بررسی می‌کنیم.", service.label):"",
    situation:service?t("در جلسهٔ شناخت، وضعیت فعلی، چالش‌ها و داده‌های موجود را با شما مشخص می‌کنیم. معیار موفقیت و اولویت قبل از آغاز ثبت می‌شود."):"",
    strategy:service?service.steps:"",
    goals:service?t("معیار موفقیت را با شما مشخص می‌کنیم. خط مبنا قبل از اجرا ثبت می‌شود و در بازبینی پایلوت با نتیجه مقایسه می‌شود."):"",
    phases:service?[
      {title:t("شناخت و طراحی"),description:service.steps,duration:t("هفتهٔ ۱ تا ۲")},
      {title:t("آزمون و بازبینی"),description:t("آزمایش در دامنهٔ مصوب اجرا می‌شود و گزارش یادگیری را با شما مرور می‌کنیم."),duration:t("هفتهٔ ۳ تا ۴ در بستهٔ آزمایشی")},
    ]:[],
    methodology:service?t("استراتژی برای هدف، ساختار برای مسئولیت‌ها، بازار برای نیاز مشتری و اجرا برای آزمون و اندازه‌گیری."):"",
    assumptions:service?t("به داده‌های توافق‌شده و حضور نمایندهٔ شما در جلسه‌های بازبینی نیاز داریم."):"",
    exclusions:service?t("خرید اشتراک، پیاده‌سازی خارج از دامنه و پشتیبانی بلندمدت به توافق جداگانه نیاز دارند."):"",
    whyMym:service?t("محمد مقدم تجربهٔ طراحی، آزمون و سنجش سامانه‌های هوشمند را در مسیر اجرا همراه شما به کار می‌گیرد."):"",
    terms:service?t("مبلغ و زمان هر بسته پس از تعیین دامنه تکمیل می‌شود. تعهد همکاری به فعالیت‌ها و خروجی‌های توافق‌شده مربوط است."):"",

    deliverables:service?[service.output,t("مستند تصمیم‌ها و قدم بعدی")]:[],
    options,recommendation:service?options[1].id:"",
    nextSteps:service?t("بستهٔ مناسب را انتخاب کنید. در جلسهٔ بعد، دامنه، زمان‌بندی و مسئول هر مرحله را نهایی می‌کنیم."):"",
    notes:"",
  };
}

export function contractTemplate(proposal?:ProposalBody,locale:Locale=proposal?.locale??"fa"):ContractBody {
  const t=(value:string)=>translate(locale,value);
  return {
    locale,
    amount_toman:0,duration_label:t("با توافق طرفین"),payment_terms:t("طبق برنامهٔ پرداخت توافق‌شده"),subject:proposal?.service||t("مشاورهٔ هوش مصنوعی کاربردی"),
    signing_city:"",start_date:"",
    clauses:[
      [t("طرفین"),t("این قرارداد میان محمد مقدم، مشاور مستقل با برند MYM، و {{client}} به‌عنوان کارفرما منعقد می‌شود. اطلاعات تکمیلی طرفین در صدر سند درج شده است.")],
      [t("موضوع"),t("موضوع همکاری {{subject}} است. چهار رکن کار عبارت‌اند از استراتژی برای هدف، ساختار برای مسئولیت‌ها، بازار برای نیاز مشتری و اجرا برای آزمون و سنجش.")],
      [t("شرح خدمات و مراحل"),proposal?.phases?.length?proposal.phases.map(p=>`- ${p.title} (${p.duration}) · ${p.description}`).join("\n"):proposal?.strategy||t("پس از جلسهٔ شناخت، دامنه و معیار موفقیت مشخص می‌شود. سپس کار در مراحل طراحی، اجرا و بازبینی در محدودهٔ توافق‌شده پیش می‌رود.")],
      [t("خروجی‌ها"),proposal?.deliverables.length?proposal.deliverables.map(item=>"- "+item).join("\n"):t("خروجی‌ها طبق شرح خدمات مصوب تحویل و در جلسهٔ بازبینی بررسی می‌شوند.")],
      [t("مدت"),t("مدت همکاری {{duration}} است. تاریخ شروع {{start_date}}.")],
      [t("مبلغ و شرایط پرداخت"),t("مبلغ کل {{amount}}، به حروف {{amount_words}} است. شرایط پرداخت {{payment}}.")],
      [t("تعهدات مشاور"),t("مشاور فعالیت‌ها و خروجی‌های توافق‌شده را با مراقبت حرفه‌ای انجام می‌دهد و وضعیت کار را گزارش می‌کند. تعهد مشاور ناظر به انجام فعالیت‌هاست و نتیجهٔ تجاری تضمین نمی‌شود.")],
      [t("تعهدات کارفرما"),t("کارفرما نمایندهٔ مسئول را معرفی می‌کند، داده و دسترسی توافق‌شده را به‌موقع فراهم می‌کند، خروجی‌ها را بازبینی می‌کند و پرداخت‌ها را طبق توافق انجام می‌دهد.")],
      [t("موارد خارج از دامنه"),proposal?.exclusions||proposal?.notes||t("تغییر دامنه، خرید اشتراک یا زیرساخت و پشتیبانی پس از تحویل، به توافق جداگانه نیاز دارد.")],
      [t("محرمانگی و مالکیت خروجی‌ها"),t("هر طرف اطلاعات محرمانهٔ طرف دیگر را فقط برای اجرای قرارداد استفاده می‌کند. شرایط استفاده از خروجی اختصاصی طبق توافق طرفین است و حقوق ابزارها و دانش پیشین برای دارندهٔ آن‌ها محفوظ است.")],
      [t("فسخ"),t("در صورت نقض تعهد اساسی، طرف زیان‌دیده موضوع را کتبی اعلام می‌کند. در صورت رفع‌نشدن در مهلت مورد توافق، فسخ و تسویهٔ کار انجام‌شده طبق توافق قابل اقدام است.")],
      [t("حل اختلاف"),t("طرفین ابتدا برای حل اختلاف از طریق مذاکره اقدام می‌کنند. در صورت بی‌نتیجه ماندن مذاکره، رسیدگی مطابق توافق مکتوب و مقررات حاکم انجام می‌شود.")],
      [t("نسخ و تأیید آنلاین"),t("متن نهایی با شماره و نسخهٔ یکتا ثبت می‌شود. تأیید آنلاین با نام و زمان ثبت‌شده به این نسخه تعلق دارد و نسخهٔ تأییدشده برای طرفین قابل دریافت است.")],
    ].map(([heading,body])=>`## ${heading}\n${body}`).join("\n\n"),
  };
}

const ones=["","یک","دو","سه","چهار","پنج","شش","هفت","هشت","نه","ده","یازده","دوازده","سیزده","چهارده","پانزده","شانزده","هفده","هجده","نوزده"];
const tens=["","","بیست","سی","چهل","پنجاه","شصت","هفتاد","هشتاد","نود"];
const hundreds=["","صد","دویست","سیصد","چهارصد","پانصد","ششصد","هفتصد","هشتصد","نهصد"];
const thousandGroups=["","هزار","میلیون","میلیارد","هزار میلیارد"];
const englishUnits=["","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
const englishTens=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
const englishGroups=["","thousand","million","billion","trillion","quadrillion"];

function englishToman(number:number) {
  if(!number)return "zero toman";
  const parts:string[]=[];
  for(let i=0;number>0;i++,number=Math.floor(number/1000)){
    const group=number%1000;
    if(!group)continue;
    const hundred=Math.floor(group/100);
    const tail=group%100;
    const digits=tail<20?englishUnits[tail]:[englishTens[Math.floor(tail/10)],englishUnits[tail%10]].filter(Boolean).join("-");
    parts.unshift([hundred&&englishUnits[hundred]+" hundred",digits,englishGroups[i]].filter(Boolean).join(" "));
  }
  return parts.join(" ")+" toman";
}

export function tomanWords(number:number,locale:Locale="fa") {
  if(locale==="en")return englishToman(number);
  if(!number)return "صفر تومان";
  const groups:string[]=[];
  for(let i=0;number>0;i++,number=Math.floor(number/1000)){
    const group=number%1000;
    if(!group)continue;
    const tail=group%100;
    const parts=[hundreds[Math.floor(group/100)],tail<20?ones[tail]:[tens[Math.floor(tail/10)],ones[tail%10]].filter(Boolean).join(" و ")].filter(Boolean).join(" و ");
    groups.unshift([parts,thousandGroups[i]].filter(Boolean).join(" "));
  }
  return groups.join(" و ")+" تومان";
}
