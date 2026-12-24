// Static tax tips: general rules about US federal tax, for reading, not tax math. No other app data touches these.
// Numbers are for tax year 2026 (the return filed in early 2027). Each tip links the IRS page it rests on, and
// `proof` lists wording that page must still contain: `npm run check-tips` fetches every page and checks it.
// Re-run it every January, when the IRS changes the numbers. Then update TAX_YEAR and TAX_DATES too, and give a tip
// a new id if its meaning changed, so people who marked the old one "Got it" see it again.
// Only type imports here, so Node can load this file straight from scripts/check-tax-tips.mjs.
import type { ISODate } from './types';

export const TAX_YEAR = 2026;
export const CHECKED_ON: ISODate = '2026-12-23';

export type TipCat = 'basics' | 'paycheck' | 'accounts' | 'investing' | 'school' | 'side' | 'new' | 'giving' | 'rich' | 'traps';
export type TipFor = 'Everyone' | 'Workers' | 'Investors' | 'Students' | 'Side gigs' | 'The wealthy';

export interface TaxTip {
  id: string;
  cat: TipCat;
  for: TipFor;
  title: string;
  body: string;
  /** Short name of the IRS page, shown as the link text. */
  source: string;
  url: string;
  /** Wording the IRS page must contain for this tip to still hold (checked case-insensitively). */
  proof: string[];
}

export const TIP_CATS: { id: TipCat; name: string }[] = [
  { id: 'basics', name: 'Basics' },
  { id: 'paycheck', name: 'Paycheck' },
  { id: 'accounts', name: 'Accounts' },
  { id: 'investing', name: 'Investing' },
  { id: 'school', name: 'School' },
  { id: 'side', name: 'Side gig' },
  { id: 'new', name: 'New 2025–28' },
  { id: 'giving', name: 'Giving' },
  { id: 'rich', name: 'How the rich do it' },
  { id: 'traps', name: 'Traps & myths' },
];

/** The "What fits you?" choices. Tips for everyone always fit. */
export const TIP_GROUPS: { id: TipFor; name: string }[] = [
  { id: 'Students', name: 'Student' },
  { id: 'Workers', name: 'Have a job' },
  { id: 'Investors', name: 'Investor' },
  { id: 'Side gigs', name: 'Side gig' },
  { id: 'The wealthy', name: 'How the rich do it' },
];

const IRS = 'https://www.irs.gov';
const CREDITS = `${IRS}/credits-and-deductions-for-individuals`;
const BRACKETS = `${IRS}/filing/federal-income-tax-rates-and-brackets`;
const EDU = `${IRS}/credits-deductions/individuals/education-credits-aotc-and-llc`;
const NEW_DEDUCTIONS = `${IRS}/newsroom/working-families-tax-cuts-tax-deductions-for-working-americans-and-seniors`;
const SCAMS = `${IRS}/help/tax-scams/recognize-tax-scams-and-fraud`;
const EXTENSION = `${IRS}/filing/get-an-extension-to-file-your-tax-return`;
const PAY_DATES = `${IRS}/faqs/estimated-tax/individuals/individuals-2`;
const CALENDAR = `${IRS}/publications/p509`;
const FORMS_1099 = `${IRS}/instructions/i1099gi`;

export const TAX_TIPS: TaxTip[] = [
  // ---------- Basics ----------
  {
    id: 'brackets', cat: 'basics', for: 'Everyone',
    title: "A raise can't tax all your pay higher",
    body: 'Brackets work in layers: only the dollars above each line get the higher rate. Moving up a bracket never taxes your whole income at the new rate.',
    source: 'IRS: rates and brackets', url: BRACKETS, proof: ['you pay the higher rate only on the part'],
  },
  {
    id: 'credit-vs-deduction', cat: 'basics', for: 'Everyone',
    title: 'Credits beat deductions',
    body: 'A $1,000 credit cuts your tax by $1,000. A $1,000 deduction cuts the income you pay tax on, so it saves $1,000 × your tax rate.',
    source: 'IRS: credits and deductions', url: CREDITS,
    proof: ['a credit is an amount you subtract from the tax you owe', 'a deduction is an amount you subtract from your income'],
  },
  {
    id: 'write-off-math', cat: 'basics', for: 'Side gigs',
    title: "Write-offs aren't free money",
    body: 'At a 12% tax rate, a $1,000 write-off saves $120. The other $880 is still gone, so buying things just to deduct them loses money.',
    source: 'IRS: credits and deductions', url: CREDITS, proof: ['a deduction is an amount you subtract from your income'],
  },
  {
    id: 'standard-deduction', cat: 'basics', for: 'Everyone',
    title: "Most people don't itemize",
    body: 'The 2026 standard deduction is $16,100 for a single filer. Itemizing only helps if your deductions add up to more than that.',
    source: 'IRS: 2026 tax numbers',
    url: `${IRS}/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill`,
    proof: ['the standard deduction rises to $16,100'],
  },
  {
    id: 'income-types', cat: 'basics', for: 'Everyone',
    title: 'Not all income is taxed alike',
    body: "Wages pay income tax plus 6.2% Social Security and 1.45% Medicare tax. Investment income doesn't pay those payroll taxes, and long-term gains get lower rates.",
    source: 'IRS Topic 751', url: `${IRS}/taxtopics/tc751`, proof: ['6.2% for the employee', '1.45% for the employee'],
  },
  {
    id: 'effective-rate', cat: 'basics', for: 'Everyone',
    title: 'Your real rate is lower',
    body: 'Total tax ÷ income is your effective rate. Because brackets stack in layers and the standard deduction is tax-free, it sits well below your top bracket.',
    source: 'IRS: rates and brackets', url: BRACKETS, proof: ['in layers called tax brackets'],
  },

  // ---------- Paycheck & filing ----------
  {
    id: 'big-refund', cat: 'paycheck', for: 'Workers',
    title: 'A big refund is a 0% loan',
    body: 'It means too much tax came out of your paychecks all year. The IRS Withholding Estimator shows what to change on your W-4.',
    source: 'IRS Withholding Estimator', url: `${IRS}/individuals/tax-withholding-estimator`, proof: ['too much tax withheld'],
  },
  {
    id: 'file-anyway', cat: 'paycheck', for: 'Workers',
    title: "File even if you don't have to",
    body: 'If tax was withheld from your pay, filing a return is how you get it back. Refundable credits pay out only on a return, too.',
    source: 'IRS: do I need to file?', url: `${IRS}/individuals/check-if-you-need-to-file-a-tax-return`,
    proof: ['consider filing anyway', 'refundable tax credit'],
  },
  {
    id: 'free-file', cat: 'paycheck', for: 'Everyone',
    title: 'Filing can cost $0',
    body: 'IRS Free File offers guided tax software free below an income limit, and Free File Fillable Forms at any income. It opens each January.',
    source: 'IRS Free File', url: `${IRS}/e-file-do-your-taxes-for-free`, proof: ['guided tax software', 'fillable forms for any income level'],
  },
  {
    id: 'extension', cat: 'paycheck', for: 'Everyone',
    title: 'An extension is to file, not pay',
    body: 'An extension moves the filing deadline to October 15, not the payment deadline. Paying what you can by April cuts the interest and penalties.',
    source: 'IRS: get an extension', url: EXTENSION, proof: ['gives you until october 15 to file', 'the extension is only for filing your return'],
  },
  {
    id: 'w2-by-feb', cat: 'paycheck', for: 'Workers',
    title: 'W-2s are due to you by Feb 1',
    body: 'Employers must hand out 2026 W-2s by February 1, 2027. If you agreed to get yours online, it gets posted on a website instead.',
    source: 'IRS Pub 509', url: CALENDAR, proof: ['for 2026 by february 1, 2027', 'agreed to receive form w-2 electronically'],
  },
  {
    id: 'file-on-time', cat: 'paycheck', for: 'Everyone',
    title: 'Filing late costs 10× more',
    body: 'Filing late costs 5% of the unpaid tax per month. Paying late costs 0.5% per month, so a return filed on time saves the bigger penalty even if the money is late.',
    source: 'IRS: failure to file penalty', url: `${IRS}/payments/failure-to-file-penalty`, proof: ['5% of the tax due', '0.5% for each month'],
  },
  {
    id: 'keep-records', cat: 'paycheck', for: 'Everyone',
    title: 'Keep records 3 years',
    body: 'The IRS generally has 3 years to question a return. Keep proof of what you paid for an investment until 3 years after filing the return for the year you sell it.',
    source: 'IRS: keeping records', url: `${IRS}/businesses/small-businesses-self-employed/how-long-should-i-keep-records`,
    proof: ['keep records for 3 years', 'the year in which you dispose of the property'],
  },

  // ---------- Accounts ----------
  {
    id: 'roth-ira', cat: 'accounts', for: 'Workers',
    title: 'Roth IRA: tax-free growth',
    body: "You put in money you've already paid tax on, and qualified withdrawals in retirement are tax-free. You need income from work to contribute.",
    source: 'IRS Topic 309', url: `${IRS}/taxtopics/tc309`, proof: ["qualified distributions aren't included in income", 'taxable compensation'],
  },
  {
    id: 'roth-access', cat: 'accounts', for: 'Workers',
    title: 'Roth money stays reachable',
    body: 'What you put into a Roth IRA (not the growth) can come back out at any time with no tax or penalty.',
    source: 'IRS Pub 590-B', url: `${IRS}/publications/p590b`, proof: ['return of your regular contributions'],
  },
  {
    id: 'roth-low-rate', cat: 'accounts', for: 'Students',
    title: 'Low-income years suit a Roth',
    body: "Roth money is taxed going in, not coming out. That trade works best in years your tax rate is low, like while you're in school.",
    source: 'IRS Pub 590-A', url: `${IRS}/publications/p590a`, proof: ["can't deduct contributions to a roth ira"],
  },
  {
    id: 'match', cat: 'accounts', for: 'Workers',
    title: 'A 401(k) match is extra pay',
    body: 'An employer match only comes if you put money in yourself. Contributing less than the match leaves part of it unclaimed.',
    source: 'IRS: plan contributions', url: `${IRS}/retirement-plans/plan-participant-employee/retirement-topics-contributions`,
    proof: ['the employer can make matching contributions'],
  },
  {
    id: 'limits', cat: 'accounts', for: 'Workers',
    title: '2026 savings limits',
    body: 'In 2026 you can put up to $7,500 into an IRA, and up to $24,500 into a 401(k) from your paycheck.',
    source: 'IRS: 2026 limits', url: `${IRS}/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500`,
    proof: ['$24,500', '$7,500'],
  },
  {
    id: 'ira-april', cat: 'accounts', for: 'Workers',
    title: 'IRAs stay open until April',
    body: "Money can go into an IRA for 2026 until April 15, 2027. From January on, tell the IRA company which year it's for, or it may count for the new year.",
    source: 'IRS Pub 590-A', url: `${IRS}/publications/p590a`,
    proof: ['by the due date for filing your return for that year, not including extensions', 'you should tell the sponsor which year'],
  },
  {
    id: 'fsa', cat: 'accounts', for: 'Workers',
    title: 'FSA money can expire',
    body: "Health FSA money left when the plan year ends is usually lost. Some plans add a grace period or let a little carry over, so the plan's own dates matter.",
    source: 'IRS Pub 969', url: `${IRS}/publications/p969`, proof: ['generally "use-it-or-lose-it" plans', 'either a grace period or a carryover'],
  },
  {
    id: 'hsa', cat: 'accounts', for: 'Workers',
    title: 'HSA: the triple tax break',
    body: 'With a qualifying high-deductible health plan, HSA money goes in tax-free, grows tax-free and comes out tax-free for medical costs.',
    source: 'IRS Pub 969', url: `${IRS}/publications/p969`, proof: ['high deductible health plan (hdhp)', 'tax-free distributions'],
  },
  {
    id: 'savers-credit', cat: 'accounts', for: 'Workers',
    title: "The Saver's Credit pays you to save",
    body: "Lower-income workers can get a credit for retirement contributions. Full-time students and anyone claimed as a dependent can't.",
    source: "IRS: Saver's Credit",
    url: `${IRS}/retirement-plans/plan-participant-employee/retirement-savings-contributions-credit-savers-credit`,
    proof: ['not claimed as a dependent', 'not a student'],
  },

  // ---------- Investing ----------
  {
    id: 'hold-a-year', cat: 'investing', for: 'Investors',
    title: 'Hold more than a year',
    body: 'Gains on investments held more than a year get the 0%, 15% or 20% rates. Sell sooner and the gain is taxed at the same rates as your wages.',
    source: 'IRS Topic 409', url: `${IRS}/taxtopics/tc409`, proof: ['more than one year', '0%', '15%', '20%'],
  },
  {
    id: 'losses-offset', cat: 'investing', for: 'Investors',
    title: 'Losses cancel gains',
    body: "Investment losses offset your gains first. Then up to $3,000 a year of what's left can offset other income, like wages.",
    source: 'IRS Topic 409', url: `${IRS}/taxtopics/tc409`, proof: ['$3,000'],
  },
  {
    id: 'carryover', cat: 'investing', for: 'Investors',
    title: 'Unused losses roll forward',
    body: "Losses past the $3,000 limit carry into future years until they're used up, so they can shield gains you make later.",
    source: 'IRS Topic 409', url: `${IRS}/taxtopics/tc409`, proof: ['carried over from previous years'],
  },
  {
    id: 'paper-loss', cat: 'investing', for: 'Investors',
    title: 'Only sold losses count',
    body: 'A price drop saves no tax until you sell. A loss counts in the year of the trade date, so the sale has to happen by Dec 31.',
    source: 'IRS Pub 550', url: `${IRS}/publications/p550`, proof: ['ends on the trade date you sold them'],
  },
  {
    id: 'wash-sale', cat: 'investing', for: 'Investors',
    title: 'The 30-day wash-sale rule',
    body: "Buy the same stock within 30 days before or after selling it at a loss, and the loss can't be deducted yet. It's added to the cost of the new shares instead.",
    source: 'IRS Pub 550', url: `${IRS}/publications/p550`,
    proof: ['within 30 days before or after the sale', 'add the disallowed loss to the cost of the new stock'],
  },
  {
    id: 'zero-rate', cat: 'investing', for: 'Investors',
    title: 'The 0% rate on gains',
    body: 'In 2026, a single filer pays 0% on long-term gains while taxable income, gains included, stays at or under $49,450.',
    source: 'IRS Bulletin 2025-45', url: `${IRS}/irb/2025-45_IRB`, proof: ['$49,450'],
  },
  {
    id: 'ira-trades', cat: 'investing', for: 'Investors',
    title: 'No yearly tax on IRA trades',
    body: "Buying and selling inside an IRA isn't taxed each year; tax waits until money comes out. The flip side: a loss inside one can't cut your tax.",
    source: 'IRS Pub 590-A', url: `${IRS}/publications/p590a`, proof: ["aren't taxed until distributed"],
  },
  {
    id: 'crypto', cat: 'investing', for: 'Investors',
    title: 'Every crypto swap counts',
    body: 'Crypto is property for tax purposes. Trading one coin for another, or spending it, counts as selling it, so track what you paid for each coin.',
    source: 'IRS: digital assets', url: `${IRS}/filing/digital-assets`, proof: ['treated as property for federal income tax purposes', 'exchange it for another digital asset'],
  },
  {
    id: 'broker-forms', cat: 'investing', for: 'Investors',
    title: 'Broker forms come last',
    body: 'Brokers get until mid-February to send a 1099-B, about two weeks later than W-2s. A return filed before it arrives can miss trades and need fixing.',
    source: 'IRS: 1099 instructions', url: FORMS_1099, proof: ['forms 1099-b, 1099-da, 1099-s', 'must be furnished by february 1'],
  },

  // ---------- School ----------
  {
    id: 'aotc', cat: 'school', for: 'Students',
    title: 'College credit: up to $2,500 a year',
    body: "The American Opportunity Credit covers the first 4 years, and 40% can be paid out even if no tax is owed. Full-time students under 24 who earn less than half their own support can't get that payout.",
    source: 'IRS: education credits', url: EDU,
    proof: ['up to $2,500 per eligible student', 'first 4 years of postsecondary', '40%', 'under age 24'],
  },
  {
    id: 'who-claims', cat: 'school', for: 'Students',
    title: 'Whoever claims you gets it',
    body: 'If your parents claim you as a dependent, only they can take your education credit, even for tuition you paid yourself.',
    source: 'IRS Pub 970', url: `${IRS}/publications/p970`, proof: ['if you claim a dependent who is an eligible student, only you can'],
  },
  {
    id: 'llc', cat: 'school', for: 'Students',
    title: 'Past year 4? Lifetime Learning',
    body: 'The Lifetime Learning Credit is worth up to $2,000 per return, for unlimited years. Grad school and courses to build job skills count.',
    source: 'IRS: education credits', url: EDU,
    proof: ['up to $2,000 per return', 'unlimited number of tax years', 'all years of postsecondary education', 'improve job skills'],
  },
  {
    id: 'scholarships', cat: 'school', for: 'Students',
    title: 'Scholarships can be taxable',
    body: 'Money spent on tuition, fees and required books is tax-free. Any part used for rent or meals counts as income.',
    source: 'IRS Topic 421', url: `${IRS}/taxtopics/tc421`, proof: ['room and board'],
  },
  {
    id: 'student-loan', cat: 'school', for: 'Students',
    title: 'Student loan interest is deductible',
    body: 'Up to $2,500 a year, without itemizing, if your income is under the limit and no one claims you as a dependent.',
    source: 'IRS Topic 456', url: `${IRS}/taxtopics/tc456`,
    proof: ['lesser of $2,500', "don't need to itemize", 'claimed as dependents'],
  },
  {
    id: 'kiddie-tax', cat: 'school', for: 'Students',
    title: 'The kiddie tax can reach students',
    body: "Full-time students under 24 whose earnings don't cover half their support can owe their parents' rate on investment income past a small amount.",
    source: 'IRS Topic 553', url: `${IRS}/taxtopics/tc553`, proof: ['under age 24', "more than half of the child's support"],
  },
  {
    id: 'tuition-dec', cat: 'school', for: 'Students',
    title: 'Spring tuition can count early',
    body: 'Tuition paid in 2026 for a term that starts in January–March 2027 counts toward a 2026 education credit, not a 2027 one.',
    source: 'IRS: education credits', url: EDU, proof: ['first 3 months of 2027 if the qualified expenses were paid in 2026'],
  },

  // ---------- Side gig ----------
  {
    id: 'all-income', cat: 'side', for: 'Side gigs',
    title: 'All side income is taxable',
    body: 'Cash, app payments and gig pay count even with no tax form. Apps only have to send a 1099-K over $20,000 and more than 200 payments.',
    source: 'IRS: Form 1099-K', url: `${IRS}/businesses/understanding-your-form-1099-k`,
    proof: ['more than $20,000 and more than 200 transactions', 'you must report all income'],
  },
  {
    id: 'se-tax', cat: 'side', for: 'Side gigs',
    title: 'Self-employment tax starts at $400',
    body: 'Once your net side profit reaches $400 in a year, you owe 15.3% self-employment tax for Social Security and Medicare, on top of income tax.',
    source: 'IRS: self-employment tax',
    url: `${IRS}/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes`,
    proof: ['self-employment tax rate is 15.3%', '$400 or more'],
  },
  {
    id: 'quarterly', cat: 'side', for: 'Side gigs',
    title: 'Pay as you go',
    body: "No one withholds tax from gig pay. If you'll owe $1,000 or more, estimated tax is due each quarter, or a penalty can apply.",
    source: 'IRS: estimated taxes', url: `${IRS}/businesses/small-businesses-self-employed/estimated-taxes`,
    proof: ['expect to owe tax of $1,000 or more'],
  },
  {
    id: 'quarter-dates', cat: 'side', for: 'Side gigs',
    title: 'The four payment dates',
    body: "Estimated tax is due April 15, June 15, September 15 and January 15. They aren't even quarters: the June payment covers just April and May.",
    source: 'IRS: when to pay', url: PAY_DATES, proof: ['jan. 1–march 31 april 15 april 1–may 31 june 15', 'jan. 15 of the following year'],
  },
  {
    id: 'real-costs', cat: 'side', for: 'Side gigs',
    title: 'Only real business costs count',
    body: "A cost must be ordinary and necessary for the business. Calling personal spending 'business' doesn't make it deductible.",
    source: 'IRS Pub 334', url: `${IRS}/publications/p334`, proof: ['both ordinary and necessary'],
  },
  {
    id: 'mixed-use', cat: 'side', for: 'Side gigs',
    title: 'Split mixed-use costs',
    body: 'Car, phone or internet used partly for the gig? Only the business share is deductible, so a mileage log kept as you go pays off.',
    source: 'IRS Topic 510', url: `${IRS}/taxtopics/tc510`, proof: ['deduct only the cost of its business use'],
  },
  {
    id: 'home-office', cat: 'side', for: 'Side gigs',
    title: 'Home office, the simple way',
    body: 'If a space is used only and regularly for the business, you can deduct $5 per square foot, up to 300 square feet.',
    source: 'IRS: simplified home office', url: `${IRS}/businesses/small-businesses-self-employed/simplified-option-for-home-office-deduction`,
    proof: ['$5 per square foot', 'maximum 300 square feet', 'exclusively used on a regular basis'],
  },
  {
    id: 'meals', cat: 'side', for: 'Side gigs',
    title: 'Meals 50%, fun 0%',
    body: "Business meals are generally 50% deductible. Entertainment, like concerts or games, isn't deductible at all.",
    source: 'IRS Pub 463', url: `${IRS}/publications/p463`, proof: ['50% of the cost of business meals', 'amusement, or recreation'],
  },
  {
    id: 'hobby', cat: 'side', for: 'Side gigs',
    title: 'A hobby gets no write-offs',
    body: "If an activity isn't run to make a profit, its income is still taxed but its costs can't be deducted.",
    source: 'IRS Pub 529', url: `${IRS}/publications/p529`, proof: ['hobby expenses'],
  },
  {
    id: 'solo-401k', cat: 'side', for: 'Side gigs',
    title: 'Gig workers can save more',
    body: "A Solo 401(k) lets a self-employed person contribute as both the employee and the employer, so the yearly limit is far above an IRA's.",
    source: 'IRS: one-participant 401(k)', url: `${IRS}/retirement-plans/one-participant-401k-plans`,
    proof: ['solo 401(k)', 'employer nonelective contributions'],
  },

  // ---------- New for 2025–2028 ----------
  {
    id: 'tips-deduction', cat: 'new', for: 'Workers',
    title: 'Tips: up to $25,000 deductible',
    body: 'For 2025–2028, people in jobs that usually get tips can deduct up to $25,000 of them, even without itemizing. It shrinks above $150,000 of income.',
    source: 'IRS: new deductions', url: NEW_DEDUCTIONS,
    proof: ['maximum annual deduction is $25,000', 'over $150,000', 'non-itemizing'],
  },
  {
    id: 'overtime', cat: 'new', for: 'Workers',
    title: 'Overtime: deduct the extra half',
    body: "For 2025–2028, you can deduct the 'half' in time-and-a-half overtime pay, up to $12,500 a year ($25,000 joint).",
    source: 'IRS: new deductions', url: NEW_DEDUCTIONS, proof: ['$12,500 ($25,000 for joint filers)'],
  },
  {
    id: 'car-loan', cat: 'new', for: 'Everyone',
    title: 'New car loan interest',
    body: 'For 2025–2028, interest on a loan for a new, US-assembled car for personal use is deductible, up to $10,000 a year. It shrinks above $100,000 of income.',
    source: 'IRS: new deductions', url: NEW_DEDUCTIONS,
    proof: ['final assembly in the united states', 'used vehicles do not qualify', 'maximum annual deduction is $10,000', 'over $100,000'],
  },
  {
    id: 'charity-small', cat: 'new', for: 'Everyone',
    title: 'Small gifts count from 2026',
    body: "Starting with tax year 2026, people who don't itemize can deduct up to $1,000 of cash gifts to charity ($2,000 joint).",
    source: 'IRS: charity deduction',
    url: `${IRS}/newsroom/irs-reminder-permanent-charitable-contribution-deduction-begins-for-returns-filed-next-year-for-taxpayers-who-do-not-itemize`,
    proof: ['$1,000', '$2,000'],
  },

  // ---------- Giving ----------
  {
    id: 'give-stock', cat: 'giving', for: 'Investors',
    title: 'Give stock, not cash',
    body: "Donate shares you've held over a year that went up: the gain is never taxed, and if you itemize you deduct the full value.",
    source: 'IRS Pub 526', url: `${IRS}/publications/p526`, proof: ['fair market value', 'capital gain property'],
  },
  {
    id: 'bunch', cat: 'giving', for: 'Everyone',
    title: 'Bunch your giving',
    body: "Giving two years' worth in one year can push you past the standard deduction, then you take the standard deduction the next year.",
    source: 'IRS Topic 501', url: `${IRS}/taxtopics/tc501`, proof: ['standard deduction or itemize'],
  },
  {
    id: 'receipts', cat: 'giving', for: 'Everyone',
    title: 'Get a letter for $250 or more',
    body: 'To deduct any single gift of $250 or more, you need a written acknowledgment from the charity.',
    source: 'IRS Topic 506', url: `${IRS}/taxtopics/tc506`, proof: ['$250 or more', 'contemporaneous written acknowledgment'],
  },
  {
    id: 'gift-dec31', cat: 'giving', for: 'Everyone',
    title: 'Card gifts count when charged',
    body: 'A charity gift on a credit card counts in the year of the charge. One made on Dec 31 is a 2026 gift, even if the card bill is paid in January.',
    source: 'IRS Pub 526', url: `${IRS}/publications/p526`, proof: ['charged on your bank credit card are deductible in the year you make the charge'],
  },
  {
    id: 'daf', cat: 'giving', for: 'The wealthy',
    title: 'Donor-advised funds',
    body: 'Big givers put a lump sum into a donor-advised fund, deduct it that year, then hand it out to charities over many years.',
    source: 'IRS Pub 526', url: `${IRS}/publications/p526`, proof: ['donor-advised funds'],
  },

  // ---------- How the rich do it ----------
  {
    id: 'buy-borrow-die', cat: 'rich', for: 'The wealthy',
    title: 'Buy, borrow, die',
    body: "Hold assets that grow, borrow against them for spending money, and never sell: a gain is only taxed when it's sold. It takes big assets and cheap loans to work.",
    source: 'IRS Topic 409', url: `${IRS}/taxtopics/tc409`, proof: ['when you sell a capital asset'],
  },
  {
    id: 'step-up', cat: 'rich', for: 'The wealthy',
    title: 'The step-up at death',
    body: "Heirs get inherited assets at their value on the day the owner died, so the gains from the owner's lifetime are never taxed as income.",
    source: 'IRS Pub 551', url: `${IRS}/publications/p551`, proof: ["the fmv of the property at the date of the individual's death"],
  },
  {
    id: 'depreciation', cat: 'rich', for: 'The wealthy',
    title: 'Rentals make paper losses',
    body: 'Landlords deduct depreciation each year even while the building gains value, which can cancel the tax on the rent. It lowers their basis, so more gain is taxed when they sell.',
    source: 'IRS Pub 527', url: `${IRS}/publications/p527`, proof: ['depreciation you deducted or could have deducted'],
  },
  {
    id: 'like-kind', cat: 'rich', for: 'The wealthy',
    title: 'Swap property, defer the tax',
    body: "Trade one investment property for another in a 1031 exchange and the gain isn't taxed yet. Keep swapping until death, and the step-up wipes it out.",
    source: 'IRS: like-kind exchanges', url: `${IRS}/businesses/small-businesses-self-employed/like-kind-exchanges-real-estate-tax-tips`,
    proof: ['section 1031', 'real property used for business or held as an investment'],
  },
  {
    id: 'backdoor-roth', cat: 'rich', for: 'The wealthy',
    title: 'The backdoor Roth',
    body: 'Over the Roth income limit? Put money into a traditional IRA with no deduction, then convert it to a Roth. Pre-tax money in other IRAs can make part of it taxable.',
    source: 'IRS Pub 590-A', url: `${IRS}/publications/p590a`,
    proof: ['nondeductible contributions', 'converting from any traditional ira into a roth ira'],
  },
  {
    id: 'gift-exclusion', cat: 'rich', for: 'The wealthy',
    title: 'Give it away while alive',
    body: 'In 2026, anyone can give up to $19,000 a year per person without filing a gift tax return. Estate tax only applies above $15 million.',
    source: 'IRS: estate and gift tax', url: `${IRS}/businesses/small-businesses-self-employed/whats-new-estate-and-gift-tax`,
    proof: ['$19,000', '$15,000,000'],
  },

  // ---------- Traps & myths ----------
  {
    id: 'scam', cat: 'traps', for: 'Everyone',
    title: 'Real IRS contact starts by mail',
    body: "The IRS starts most contact by regular mail. It won't demand instant payment by gift card, prepaid debit card or wire transfer.",
    source: 'IRS: is it really the IRS?', url: `${IRS}/newsroom/how-to-know-its-really-the-irs-calling-or-knocking-on-your-door`,
    proof: ['initiates most contacts through regular mail', 'gift card or wire transfer'],
  },
  {
    id: 'ghost-preparer', cat: 'traps', for: 'Everyone',
    title: "Avoid 'ghost' preparers",
    body: "A paid preparer must sign your return and include their PTIN. The IRS says never to sign a blank return or let your refund go to the preparer's account.",
    source: 'IRS: choosing a tax pro', url: `${IRS}/newsroom/tips-for-choosing-a-tax-professional`,
    proof: ['must sign and include their ptin', 'never sign a blank or incomplete return', "not into the preparer's bank account"],
  },
  {
    id: 'truck-myth', cat: 'traps', for: 'Side gigs',
    title: "The 'write off a truck' myth",
    body: "Section 179 can write off a work vehicle all at once, but it only saves your tax rate's share. A $60,000 truck still costs most of $60,000.",
    source: 'IRS Pub 946', url: `${IRS}/publications/p946`, proof: ['section 179'],
  },
  {
    id: 'shelters', cat: 'traps', for: 'Everyone',
    title: 'Too good to be true usually is',
    body: "If a tax trick sounds too good to be true, it probably is. The IRS warns that viral social media tax advice leads people to claim credits they don't qualify for.",
    source: 'IRS: tax scams', url: SCAMS, proof: ['too good to be true', 'bad tax advice on social media'],
  },
  {
    id: 'forms-match', cat: 'traps', for: 'Everyone',
    title: 'The IRS gets copies of your forms',
    body: 'Employers, banks and brokers send the IRS a copy of every W-2 and 1099. Leave one off your return and a CP2000 letter usually follows.',
    source: 'IRS: CP2000 notice', url: `${IRS}/individuals/understanding-your-cp2000-series-notice`,
    proof: ['third parties, such as employers or financial institutions'],
  },
];

/** Days since 1970-01-01 for an ISO date, in UTC so daylight saving never shifts it. */
const dayNumber = (iso: ISODate) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
};

/** Every tip once, dealt out one category at a time, so neighbouring days show different topics. */
export const TIP_ROTATION: TaxTip[] = (() => {
  const piles = TIP_CATS.map((c) => TAX_TIPS.filter((t) => t.cat === c.id));
  const longest = Math.max(...piles.map((p) => p.length));
  const out: TaxTip[] = [];
  for (let i = 0; i < longest; i++) for (const pile of piles) if (pile[i]) out.push(pile[i]);
  return out;
})();

export interface TaxDate {
  /** First day its tips lead the daily card. */
  from: ISODate;
  /** The deadline, and the last day they lead. */
  by: ISODate;
  name: string;
  /** Tip ids. Each must really depend on this date, because the card shows the date next to it. */
  tips: string[];
  /** Checked by scripts/check-tax-tips.mjs, like a tip's. */
  url: string;
  proof: string[];
}

/**
 * Deadlines that make some tips matter now, in order. They are real dates (weekends and holidays already moved),
 * so after the last one nothing leads: a missed January update can't show a wrong date.
 */
export const TAX_DATES: TaxDate[] = [
  {
    from: '2026-12-01', by: '2026-12-31', name: 'Year end',
    tips: ['paper-loss', 'wash-sale', 'losses-offset', 'tuition-dec', 'gift-dec31', 'fsa'],
    url: `${IRS}/publications/p550`, proof: ['the year in which the trade date occurs'],
  },
  {
    from: '2027-01-08', by: '2027-01-15', name: 'Estimated tax', tips: ['quarter-dates', 'quarterly'],
    url: `${IRS}/publications/p505`, proof: ['next payment is due january 15, 2027'],
  },
  {
    from: '2027-01-25', by: '2027-02-01', name: 'W-2s arrive', tips: ['w2-by-feb'],
    url: CALENDAR, proof: ['for 2026 by february 1, 2027'],
  },
  {
    from: '2027-02-09', by: '2027-02-16', name: 'Broker forms arrive', tips: ['broker-forms'],
    url: FORMS_1099, proof: ['february 28* february 15** 1099-c'],
  },
  {
    from: '2027-03-15', by: '2027-04-15', name: 'Tax day',
    tips: ['ira-april', 'file-on-time', 'free-file', 'extension', 'file-anyway', 'who-claims', 'aotc', 'quarter-dates'],
    // The holidays decide what moves: Feb 15, 2027 is one, so broker forms get until the 16th. Apr 15 isn't.
    url: CALENDAR, proof: ['due on the 15th day of the 4th month', "february 15—washington's birthday", 'april 16—district of columbia emancipation day'],
  },
  {
    from: '2027-06-08', by: '2027-06-15', name: 'Estimated tax', tips: ['quarter-dates', 'quarterly'],
    url: PAY_DATES, proof: ['april 1–may 31 june 15'],
  },
  {
    from: '2027-09-08', by: '2027-09-15', name: 'Estimated tax', tips: ['quarter-dates', 'quarterly'],
    url: PAY_DATES, proof: ['june 1–aug. 31 sept. 15'],
  },
  {
    from: '2027-10-08', by: '2027-10-15', name: 'Extended returns', tips: ['extension'],
    url: EXTENSION, proof: ['until october 15 to file'],
  },
];

/** The deadline whose tips lead today, if there is one. */
export const taxDateOn = (today: ISODate): TaxDate | null => TAX_DATES.find((d) => d.from <= today && today <= d.by) ?? null;

/** With nothing picked, every tip fits. */
export const tipFits = (tip: TaxTip, picks: readonly TipFor[]) => tip.for === 'Everyone' || !picks.length || picks.includes(tip.for);

/**
 * Today's tip. It stays the same all day unless "Got it" or new picks move it on. Near a deadline that deadline's
 * tips lead, and `date` says which; then come the other tips that fit. Once every one is learned, they all come round again.
 */
export function dailyTip(today: ISODate, picks: readonly TipFor[], learned: readonly string[]): { tip: TaxTip; date: TaxDate | null } {
  const fits = TIP_ROTATION.filter((t) => tipFits(t, picks));
  const left = fits.filter((t) => !learned.includes(t.id));
  const date = taxDateOn(today);
  const due = date ? left.filter((t) => date.tips.includes(t.id)) : [];
  const pool = due.length ? due : left.length ? left : fits;
  const n = pool.length;
  return { tip: pool[((dayNumber(today) % n) + n) % n], date: due.length ? date : null };
}

/** Lowercase without the punctuation people skip or phones change: "401k" finds 401(k), "w2" W-2, "2500" $2,500. */
const plain = (s: string) => s.toLowerCase().replace(/['‘’(),-]/g, '');
const SEARCHABLE = TAX_TIPS.map((t) => ({ tip: t, text: plain(`${t.title} ${t.body} ${TIP_CATS.find((c) => c.id === t.cat)!.name}`) }));

/** Tips whose title, text or topic contains every word typed. */
export function searchTips(query: string): TaxTip[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return words.length ? SEARCHABLE.filter(({ text }) => words.every((w) => text.includes(w))).map(({ tip }) => tip) : [];
}
