// Checkout and server use one version of the disclosure, but only the server
// creates the invoice and validates the plan/price.
export const QPAY_CONSENT_VERSION='qpay-cloud-photo-2026-12-14-v2';
export const QPAY_BANK_LABEL='БАТУ МАЙНД';
export const QPAY_PREMIUM_PLANS=Object.freeze({
 days7:Object.freeze({amount:134910,days:7,label:'7 хоногийн линк'}),
 days30:Object.freeze({amount:149900,days:30,label:'30 хоногийн линк'}),
 lifetime:Object.freeze({amount:174900,days:null,label:'Насан туршийн линк + зураг солих эрх'}),
});
