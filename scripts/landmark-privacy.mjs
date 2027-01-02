// Saring nama dan kategori kurasi sebelum menampilkan detail publik.
const contact = /(?:\d[\s().+-]*){8}|@|https?:|www\.|wa\.me/i;
const residential =
  /perumahan|apartemen|tempat tinggal|kondominium|rumah kayu|rumah wisata|hunian|kediaman|asrama|kosan|kontrakan|residen/i;
const personal =
  /\b(?:rmh|ruma|rumh|rumahku|rumahnya|omahku|rmhku|kediaman|hunian|kontrakan|kosan|residence|pribadi|private|rumah dinas|rumah keluarga)\b|\b(?:rumah|omah|home|house|dalem)\s+(?:e|nya|pak|bu|ibu|bpk|bp|bapak|mas|mbak|mbah|lek|kang|mb|ketua|kades|kadus)\b/i;
const ambiguous =
  /\b(?:rumah(?!\s+(?:sakit|makan|bersalin|kopi|produksi|belajar|baca|jahit|sehat|kreatif)\b)|omah|home|house|dalem)\b|^(?:pak|mas|mbak|ibu|bpk|mbah|bp|bu|sdr)\b/i;
// Untuk merek yang menyerupai hunian, cocokkan jenis usaha dengan nama.
// Kategori tanpa bukti aktivitas di nama tidak cukup.
const businesses = [
  [
    /^(?:restoran|kedai|warung|kafe|rumah makan)\b/i,
    /\b(?:angkringan|warkop|wedangan|kopi|cof+e+ house|house of coffee|omah (?:coffee|kerang|duren|geprek|bandeng|bakso|seblak|jajan|es kangen|monster coklat)|warung omah)\b/i,
  ],
  [/^(?:klinik perawatan kulit|salon kecantikan)$/i, /\bbeauty house\b/i],
  [/^toko roti$/i, /\bhome bakery\b/i],
  [/^toko swalayan$/i, /^toko .+ home shopping$/i],
  [
    /^kantor perusahaan$/i,
    /\b(?:creative house jasa|furniture home and office furniture)\b/i,
  ],
  [/^jasa penyewaan peralatan audio visual$/i, /^sdr audio$/i],
  [/^pusat bisnis$/i, /\bhome market$/i],
  [/^pusat pendidikan$/i, /^bimbel omah sinau\b/i],
  [/^layanan binatu$/i, /\bhome laundry$/i],
];

export function publishable(name, category = "") {
  const label = name
    .normalize("NFKC")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !label ||
    contact.test(label) ||
    personal.test(label) ||
    residential.test(category)
  )
    return false;
  if (!ambiguous.test(label)) return true;
  if (
    /\b(?:rumah|pak|mas|mbak|ibu|bpk|mbah|bp|bu|bapak|mak|eyang|jalan|jl|blok|rt|rw|no|gang|gg)\b/i.test(
      label,
    )
  )
    return false;
  return businesses.some(
    ([type, brand]) => type.test(category.trim()) && brand.test(label),
  );
}
