/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
export const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
