import type { Metadata } from "next";
import "@fontsource-variable/vazirmatn";
import "@fontsource/poppins/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title:{default:"مدیریت مشتریان MYM",template:"%s | MYM"},
  description:"فضای کاری مشاورهٔ هوش مصنوعی MYM",
  robots:{index:false,follow:false},
  icons:{icon:"/mym-logo.jpg"},
};

export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="fa" dir="rtl"><body>{children}</body></html>;
}
