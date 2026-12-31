'use strict';

const nodemailer = require('nodemailer');
const { config } = require('./config');

let transport;

// False until the server has its email settings.
const isReady = () => Boolean(config.email.smtpHost && config.email.from);

function getTransport() {
  const { smtpHost, smtpPort, smtpSecure, smtpUser, smtpPassword } = config.email;
  if (!isReady()) throw new Error('SMTP_HOST and MAIL_FROM must be configured');
  if (!transport) {
    transport = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      ...(smtpUser ? { auth: { user: smtpUser, pass: smtpPassword } } : {}),
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    });
  }
  return transport;
}

// In both languages: the server does not know which one the person reads.
async function sendPasswordReset(email, url) {
  const en = 'Use this one-time link to reset your password. It expires in one hour:';
  const ar = 'استخدم هذا الرابط لمرة واحدة لإعادة تعيين كلمة المرور. تنتهي صلاحيته خلال ساعة:';
  return getTransport().sendMail({
    from: config.email.from,
    to: email,
    subject: 'Reset your Smart Mappia password | إعادة تعيين كلمة المرور',
    text: `${en}\n${ar}\n\n${url}\n`,
    html: `<p>${en}</p><p dir="rtl">${ar}</p><p><a href="${url}">Reset password | إعادة تعيين كلمة المرور</a></p>`,
  });
}

// `to` is passed as an object so one typed address can never become several.
async function sendReceiptAlert(email, { title, code, amount, url }) {
  const total = `SAR ${Number(amount).toFixed(2)}`;
  return getTransport().sendMail({
    from: config.email.from,
    to: { name: '', address: email },
    subject: `${title}: ${total}`,
    text: `${title}\n\nCode: ${code}\nAmount: ${total}\n\nCheck that the money arrived, then confirm the payment:\n${url}\n`,
    html: `<h2>${title}</h2><p>Code: <strong>${code}</strong><br>Amount: <strong>${total}</strong></p>`
      + `<p>Check that the money arrived, then confirm the payment.</p><p><a href="${url}">Open Smart Mappia</a></p>`,
  });
}

async function sendReceiptAlertsOn(email) {
  const message = 'You will get an email here each time a customer uploads a payment receipt.';
  return getTransport().sendMail({
    from: config.email.from,
    to: { name: '', address: email },
    subject: 'Smart Mappia receipt alerts are on',
    text: `${message}\n`,
    html: `<p>${message}</p>`,
  });
}

module.exports = { sendPasswordReset, sendReceiptAlert, sendReceiptAlertsOn, getTransport, isReady };
