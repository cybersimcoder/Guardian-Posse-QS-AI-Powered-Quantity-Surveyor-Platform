import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
const email = process.env.GMAIL_EMAIL;
const pass = process.env.GMAIL_APP_PASSWORD;
console.log("GMAIL_EMAIL length:", email?.length, "value:", email);
console.log("GMAIL_APP_PASSWORD length:", pass?.length);
const t = nodemailer.createTransport({ host:"smtp.gmail.com", port:465, secure:true, auth:{user:email, pass}});
try { await t.verify(); console.log("SMTP: OK"); } catch(e){ console.log("SMTP: FAIL", e.message); }
const c = new ImapFlow({host:"imap.gmail.com", port:993, secure:true, auth:{user:email, pass}, logger:false});
try { await c.connect(); console.log("IMAP: OK"); await c.logout(); } catch(e){ console.log("IMAP: FAIL", e.message); }
