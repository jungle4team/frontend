/** 시세와 주문이 공유하는 한국 거래일. */
export const tradingDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())
