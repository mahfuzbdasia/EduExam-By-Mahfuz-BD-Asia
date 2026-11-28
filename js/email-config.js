// ============================================================
// EMAIL REPORT CONFIG (EmailJS) — একাধিক account সাপোর্ট করে
// ============================================================
// প্রতিটা EmailJS account-এ আলাদা Service + Template বানাও (ভ্যারিয়েবল একই):
//   to_email, student_name, exam_title, score, max_score, percent, breakdown
// একটা account-এর মাসিক limit শেষ হলে নিজে থেকেই পরের account-এ চলে যাবে।
//
// নিচের "KEY_2/3/4" জায়গাগুলো নিজের মান দিয়ে বদলাও। যেগুলো "KEY_" দিয়ে
// শুরু (এখনও বদলানো হয়নি), সেগুলো স্কিপ হবে।
//
// নিরাপত্তা: প্রতিটা account-এর EmailJS dashboard -> Security -> Allowed
// domains-এ শুধু তোমার সাইটের ডোমেইন দাও।
// ============================================================

window.EMAILJS_ACCOUNTS = [
  { publicKey: "rT0N25gtcyk3xP5M3", serviceId: "service_brbhzd2", templateId: "EduExam" },
  { publicKey: "pXYVMP-T8TEMMV1g2", serviceId: "service_7o8v6c7", templateId: "EduExam1" },
  { publicKey: "n8fWbYR3TrThO2C8Y", serviceId: "service_9tvnojr", templateId: "EduExam2" },
  { publicKey: "KEY_4", serviceId: "service_xxx4", templateId: "template_xxx4" },
];
