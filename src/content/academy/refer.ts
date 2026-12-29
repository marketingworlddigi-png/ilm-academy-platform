// The public "Refer a family" page. The percentage is the owner's own setting (Fees, Referrals), so every sentence that names it is built
// from the number the database returns and the page does not exist while the program is off. The rules below are the ones the database
// enforces (migration 58): if one of them changes there, change it here too.

export const REFER_META = {
  title: "Refer a Family: Share Quran Lessons and Both Families Get a Credit",
  description: "Tell a family you know about the academy. When they start and pay their first fee, you both get a credit off one month's fee. How it works and the rules.",
};

export const REFER_HREF = "/refer-a-family";

export function referContent(percent: number) {
  return {
    answer: `Tell a family you know about the academy. When they start and their first fee is approved, you both get a credit of ${percent}% off one month's fee.`,
    gets: {
      eyebrow: "What each family gets",
      title: "A credit for you, and one for the family you told",
      lead: "Both families get the same credit. It is a percentage off one month's fee, not cash.",
      big: `${percent}%`,
      bigNote: "off one month's fee, for each of the two families",
      you: `Your credit appears on your fees page once the family you told has had their first fee approved.`,
      them: "Their credit appears on their fees page at the same time. It comes off a later fee, because their first fee is already paid by then.",
    },
    steps: [
      { h: "Get your personal code", p: "Sign in to the student area and open Refer a family. You will find a code and a link that belong only to you." },
      { h: "Share it with a family you know", p: "Send the link in a message or an email, or give them the code. They open the link, or type the code in the box on the free trial form." },
      { h: "Both credits arrive", p: "When the new family's first fee is approved, a credit appears on each family's fees page. Neither family sees the other's name." },
    ],
    rulesTitle: "The rules, in plain words",
    rulesLead: "They are short, and they are the same for every family.",
    rules: [
      "Any family with a child or an adult studying with us can refer. The code and the link are personal.",
      "The family you tell must be new. They must not have paid the academy before, and they must use a different email address from yours.",
      "A family can be referred once. If it uses two codes, the first one counts.",
      "The credit is given after the new family's first fee is approved. A free trial class alone does not earn one.",
      `A credit is ${percent}% off one fee that has no discount and no payment sent yet. It always leaves something to pay, it cannot be exchanged for cash or given to someone else, and it ends 12 months after it is given.`,
      "If the fee a credit was used on is cancelled, the credit comes back.",
      "A referral that does not follow these rules can be declined.",
    ],
    careTitle: "Share with people who would like to hear from you",
    care: "Tell friends and relatives who are already looking for Quran lessons for their children or themselves. Please do not post the link in public groups or send it to people who have not asked.",
    faqTitle: "Questions about referring a family",
    faq: [
      { q: "How much do I get for referring a family?", a: `A credit of ${percent}% off one month's fee, for each new family that starts and has their first fee approved. The family you told gets the same.` },
      { q: "When does my credit arrive?", a: "When the new family's first fee payment is approved by the academy. Sending a free trial request, or attending a trial class, does not earn a credit yet." },
      { q: "Can I refer more than one family?", a: "Yes. Each new family you tell, once their first fee is approved, earns you one more credit." },
      { q: "Where do I use my credit?", a: "On your fees page there is a box that lists your credits. Choose a fee that has no discount and no payment sent yet, and apply the credit to it." },
      { q: "Will the family I refer see my name?", a: "No. You see how many referrals are waiting or finished, and they see that they used a code. Neither family sees the other's name." },
      { q: "Can a family who studied here before be referred?", a: "No. The credit is for families who have not paid the academy before." },
    ],
    studentCta: "Open Refer a family",
    studentNote: "Already studying with us? Your code is in the student area.",
  };
}
