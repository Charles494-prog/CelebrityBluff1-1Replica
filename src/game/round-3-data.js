export const FACT = 'FACT';
export const BLUFF = 'BLUFF';

export const TOPICS = [
  {
    name: 'TURUAN MO KO',
    question: 'Ayon sa pag-aaral ng google, mula 2012 hanggang 2015, ano ang most searched tutorial o “how to” video sa youtube?',
    choices: [
      { text: 'How to Draw', answer: FACT },
      { text: 'How to lose weight', answer: BLUFF },
      { text: 'How to tie a tie', answer: FACT },
      { text: 'How to find love', answer: BLUFF },
      { text: 'How to get 6 packs in 3 Minutes', answer: FACT },
      { text: 'How to Kiss', answer: FACT },
    ],
    bonus: {
      question: 'Sa anong uri ng videos kilala ang youtube channel na “wikiHow”?',
      choices: [
        { text: 'How to Draw', answer: BLUFF },
        { text: 'How to get 6 packs in 3 minutes', answer: BLUFF },
        { text: 'How to tie a tie', answer: BLUFF },
        { text: 'How to Kiss', answer: FACT },
      ],
    },
  },
  {
    name: 'GUSTO KO DYAN',
    question: 'Ayon sa artikulo ng digido.ph, alin sa mga sumusunod ang unang apat na in-demand job opportunities sa Pilipinas nitong nakalipas na 2024?',
    choices: [
      { text: 'Nurse', answer: BLUFF },
      { text: 'Copywriter', answer: FACT },
      { text: 'Civil Engineer', answer: BLUFF },
      { text: 'Call Center Agent', answer: FACT },
      { text: 'Fastfood Worker', answer: FACT },
      { text: 'IT Specialist', answer: FACT },
    ],
    bonus: {
      question: 'Ano ang dating trabaho ng CEO / Millionaire na si Antonio Neri ayon sa kaniyang LinkedIn account?',
      choices: [
        { text: 'Call Center Agent', answer: FACT },
        { text: 'IT Specialist', answer: BLUFF },
        { text: 'Fastfood Worker', answer: BLUFF },
        { text: 'Copywriter', answer: BLUFF },
      ],
    },
  },
  {
    name: 'BIBILHIN KO YAN',
    question: 'Ayon sa survey ng National Book Development Board, Anu-Ano ang apat na pinaka popular na klase ng libro ang binibili ng mga Pilipino?',
    choices: [
      { text: 'Bible', answer: FACT },
      { text: 'Health and Medicine', answer: BLUFF },
      { text: 'Cooking', answer: FACT },
      { text: 'Science', answer: BLUFF },
      { text: 'Romance & Novel', answer: FACT },
      { text: 'History', answer: FACT },
    ],
    bonus: {
      question: 'Anong klaseng libro ang mga tinaguriang "Pseudepigrapha"?',
      choices: [
        { text: 'Bible', answer: FACT },
        { text: 'Cooking', answer: BLUFF },
        { text: 'Romance and Novel', answer: BLUFF },
        { text: 'History', answer: BLUFF },
      ],
    },
  },
];
