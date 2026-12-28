import type { Tr } from "@/lib/i18n/t";

/** Everything the application wizard (a client component) shows, translated on the server and passed down as plain strings. */
export function wizardCopy(t: Tr): Record<string, string> {
  return {
    steps: [t("WhatsApp"), t("Student"), t("Course and time"), t("Review")].join("|"),
    progress: t("Application progress"),
    working: t("Please wait..."), next: t("Continue"), back: t("Back"), review: t("Review my answers"), send: t("Send my application"),
    step1Title: t("Confirm your WhatsApp number"),
    step1Lead: t("The academy will message you on WhatsApp about your class. We send a 6-digit code to check that the number is yours."),
    countryCode: t("Country code"), whatsapp: t("WhatsApp number"),
    whatsappHint: t("Type the number without the country code. A leading 0 is removed for you."),
    sendCode: t("Send code"), codeLabel: t("6-digit code"), verify: t("Verify"), resend: t("Send a new code"), changeNumber: t("Change number"),
    verified: t("Your WhatsApp number is verified."), verifyFirst: t("Verify your WhatsApp number first."),
    notConfigured: t("WhatsApp codes are not switched on for this site yet. Carry on, and the academy will confirm your number on WhatsApp."),
    step2Title: t("About the student"), step2Lead: t("Fill this in for the person who will study."),
    firstName: t("First name"), lastName: t("Last name"), fatherName: t("Father's name (optional)"), gender: t("Gender"),
    dob: t("Date of birth"), country: t("Country"), city: t("City"),
    step3Title: t("Course and timing"), step3Lead: t("Tell the academy what you would like to study, and when."),
    course: t("Course"), noCourse: t("I am not sure yet. I would like advice."), language: t("Teaching language"),
    days: t("Class days"), daysHint: t("Choose every day you can attend."), dayRequired: t("Choose at least one class day."),
    time: t("Preferred time"), chooseTime: t("Choose a time"), profession: t("Profession (optional)"),
    fee: t("About the fee"), message: t("Anything else the academy should know? (optional)"),
    step4Title: t("Check and send"), step4Lead: t("Read your answers once more. The academy will read them before they contact you."),
    student: t("Student"), cityCountry: t("City and country"),
    noCharge: t("Nothing is charged here. The academy contacts you on WhatsApp, and you pay the academy directly if the course has a fee."),
  };
}

/** The four steps in words, for the "How to apply" guide. */
export function guideSteps(t: Tr) {
  return [
    { title: t("Confirm your WhatsApp number"), text: t("Choose your country code and type your number. We send a 6-digit code to WhatsApp. Type it in to prove the number is yours.") },
    { title: t("Tell us about the student"), text: t("Name, father's name, date of birth and city. If you are applying for a child, fill in the child's details.") },
    { title: t("Choose a course, days and time"), text: t("Pick the course, the days you can attend and the time that suits you. The academy will confirm the timetable.") },
    { title: t("Check and send"), text: t("Read your answers once more and send. The academy replies on WhatsApp, usually within a day or two.") },
  ];
}
