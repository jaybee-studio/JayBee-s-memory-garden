export const SITE = "https://dursamj.online/";
export const PAGE = "61597420502048";
export const MESSENGER = "https://m.me/" + PAGE;
const pack = SITE + "#packages";
const help = SITE + "#buyer-help";
export const MENU = [{title:"Багц, үнэ",payload:"PRICE"},{title:"Жишээ үзэх",payload:"DEMO"},{title:"Захиалах",payload:"ORDER"},{title:"Ажилтантай ярих",payload:"HUMAN"}];
export const normalize = input => String(input ?? "").normalize("NFKC").toLowerCase().trim().replace(/\s+/g," ");
const prices = "Бидний түүх — 7,900₮ (цахим цомог)\nНандин дурсамж — 39,900₮\nХайрын музей — 79,900₮\nМөнхийн цэцэрлэг — 149,900₮\n\nБагцуудаа харьцуулах: " + pack;
export function intent(input) {
  const t = normalize(input);
  if (/буцаалт|буцааж|давхар төл|мөнгө хасаг|алдаа|гомдол|ажилтан|админ|хүнтэй|хүсэлт|захиалг.{0,5}(шалгах|код|ирээгүй)|^human$|^help$|тусламж|refund|operator|ajiltan/.test(t)) return "human";
  if (/бидний түүх|цахим цомог|album|tsomog/.test(t)) return "album";
  if (/мөнхийн цэцэрлэг|premium|премиум/.test(t)) return "premium";
  if (/хайрын (түүх|музей)|museum|музей/.test(t)) return "museum";
  if (/нандин дурсамж/.test(t)) return "garden";
  if (/үнэ|хэдэн төгрөг|багц|хэд вэ|\b(une|unee|price|hed ve)\b/.test(t)) return "price";
  if (/төлбөр|данс|qpay|payment|tolbor|и[ -]?баримт|ebarimt/.test(t)) return "payment";
  if (/хэзээ|хэд хоног|хэр удах|хэдийд|хүчинтэй/.test(t)) return "timing";
  if (/демо|жишээ|үзэх|\b(demo|uzeh)\b/.test(t)) return "demo";
  if (/захиал|\b(zahial|zahialah|order)\b/.test(t)) return "order";
  if (/зураг|захидал|хөгжим|нууцлал|\b(zurag)\b/.test(t)) return "photos";
  if (/баярлалаа|thanks/.test(t)) return "thanks";
  if (/^get_started$|^сайн\b|сайн байна уу|^сайн уу|^(hi|hello|sain uu|sain baina uu)[!. ]*$/.test(t)) return "hello";
  return "unknown";
}
export function reply(input) {
  switch(intent(input)){
    case "human": return "Захиалгын асуудал эсвэл нэмэлт хүсэлтээ ажилтантай хувийн зурвасаар ярилцаарай. Картын мэдээлэл, нууц код, хувийн зургаа чатад бүү илгээгээрэй. " + MESSENGER;
    case "album": return "Бидний түүх — 7,900₮. 10 хүртэл зураг, захидал, ая, хугацааны тоолууртай цахим цомог. Бэлэн жишээ: " + SITE + "story.html?view=gift";
    case "premium": return "Мөнхийн цэцэрлэг — 149,900₮. Алтан 3D орчин, 100 хүртэл зураг, автомат аялал. " + pack;
    case "museum": return "Хайрын музей — 79,900₮. 50 хүртэл зурагтай 3D үзэсгэлэн, хосын дүр, захидал, автомат аялал. " + pack;
    case "garden": return "Нандин дурсамж — 39,900₮. 20 хүртэл зураг, нар жаргах 3D цэцэрлэг, захидал, хугацааны тоолуур. " + pack;
    case "price": return prices;
    case "demo": return "Зураг, захидалтай цомог болон 3D бэлгийн жишээг эндээс сонгож үзээрэй: " + pack;
    case "order": return "Сайтаас багцаа сонгоод захиалгын алхмуудыг дагаарай. Эцсийн дүн, төлбөрийн нөхцөл захиалгын цонхонд харагдана. " + pack;
    case "payment": return "Зөвхөн захиалгын цонхонд харагдах төлбөрийн зааврыг дагаарай. Мөнгө хасагдсан бол дахин төлөхөөсөө өмнө захиалгын төлөвөө шалгаарай. " + help;
    case "timing": return "Хүлээн авах огноо эсвэл холбоосын хугацаа чухал бол захиалахаасаа өмнө багцын нөхцөлийг шалгаж, ажилтнаас лавлаарай. " + MESSENGER;
    case "photos": return "Өөрийн эсвэл ашиглах зөвшөөрөлтэй зургаа сайт дээр багц сонгохдоо оруулаарай. Хувийн зураг, захидлаа чат эсвэл комментод битгий үлдээгээрэй. " + help;
    case "thanks": return "Танд баярлалаа. Нандин дурсамжаа сайхан бэлэг болгоорой. ♡";
    case "hello": return "Сайн байна уу? Дурсамжийн цэцэрлэгт тавтай морилно уу. 🌿 Цахим цомог эсвэл 3D бэлгийн багц сонгоход тань тусалъя.";
    default: return "Багц, үнэ, жишээ, захиалгаас алийг нь сонирхож байна вэ? Өөр зүйл бол «Ажилтантай ярих»-ыг сонгоорой.";
  }
}
export function commentReply(input) {
  const t = normalize(input);
  if (!t || t.length > 100 || /[0-9@]|https?:|төлбөр|данс|хувийн|буцаалт|алдаа|гомдол|захиалг[а-яөү]*( маань| минь| хэзээ| ирээгүй| шалга)/.test(t)) return null;
  const clean = t.replace(/[?!.,…]+/g,"").trim();
  if (/^(үнэ|үнэ хэд вэ|хэд вэ|үнээ хэлээч|багцын үнэ|une|unee|hed ve|price)$/.test(clean)) return "Цахим цомог 7,900₮, 3D бэлэг 39,900₮-өөс эхэлнэ. Багц, жишээ: " + pack;
  if (/^(демо|жишээ үзэх|жишээ байна уу|demo|жишээ)$/.test(clean)) return "Цомог, 3D бэлгийн жишээг эндээс үзээрэй: " + pack;
  if (/^(яаж захиалах вэ|яаж захиалах|захиалах|zahialah|order)$/.test(clean)) return "Загвар, багцаа сонгоод сайтаас захиалаарай: " + pack;
  return null;
}
