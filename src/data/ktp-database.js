// База КТП по умолчанию пустая — каждый учитель создаёт и импортирует своё КТП в личном кабинете
const KTP_DATABASE = {};
const BUILTIN_KTP_META = {};
const KTP_OFFSET_SLOTS = [];

Object.assign(globalThis, {
  KTP_DATABASE,
  BUILTIN_KTP_META,
  KTP_OFFSET_SLOTS,
});

export {
  KTP_DATABASE,
  BUILTIN_KTP_META,
  KTP_OFFSET_SLOTS,
};
