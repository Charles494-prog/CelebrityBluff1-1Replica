const files = '/game/round-1/';

export const OVAL = `${files}oval.webp`;
export const CARD_FACE = `${files}card-face.webp`;
export const CARD_BACK = `${files}card-back.webp`;

export const SOUNDS = {
  reveal: `${files}reveal.wav`,
  card: `${files}select.mp3`,
  FACT: `${files}fact.wav`,
  BLUFF: `${files}bluff.wav`,
};

export const BOARDS = [
  {
    cards: [
      {
        title: 'SUPER TAGAL!',
        points: 20,
        picture: `${files}picture-tagal.webp`,
        question: 'Batay sa pinakamalalang traffic jam sa mundo na naganap sa Beijing, China noong 2010, umabot sa puntong ang mga sasakyan ay nakakausad lamang ng isang kilometro sa loob ng _______.',
        fact: 'Sa traffic jam sa Beijing noong 2010, ang mga sasakyan ay nakakausad lamang ng…',
        answer: '1 KILOMETRO KADA ISANG ARAW',
      },
      {
        title: 'SUPER DAMI!',
        points: 20,
        picture: `${files}picture-dami.webp`,
        question: 'Ang isang snail o suso ay mayroong humigit-kumulang na 25,600 na ano?',
        fact: 'Ang isang snail o suso ay may humigit-kumulang na 25,600 na…',
        answer: 'NGIPIN',
      },
      {
        title: 'SUPER TAKOT!',
        points: 20,
        picture: `${files}picture-takot.webp`,
        question: 'Sa anong bagay takot ang isang taong may “Cherophobia”?',
        fact: 'Ang taong may “Cherophobia” ay takot sa…',
        answer: 'MASAYA',
      },
    ],
  },
  {
    cards: [
      {
        title: 'BAKIT KA TUMATAWAG',
        points: 30,
        picture: `${files}picture-tumatawag.webp`,
        question: 'Anong salita ang gusto ni Alexander Graham Bell na sabihin ng mga tao sa pagsagot ng telepono, sa halip na “Hello”?',
        fact: 'Ang gusto ni Alexander Graham Bell na isagot sa telepono, sa halip na “Hello”, ay…',
        answer: 'AHOY',
      },
      {
        title: 'BAKIT KA PINALITAN',
        points: 30,
        picture: `${files}picture-pinalitan.webp`,
        question: 'Ang mga unang telephone operators ay mga lalaki ngunit pinalitan ng mga babae. Bakit?',
        fact: 'Pinalitan ng mga babae ang mga lalaking telephone operator dahil sila ay…',
        answer: 'BASTOS / PALAMURA',
      },
      {
        title: 'BAKIT KA NAGKASAKIT',
        points: 30,
        picture: `${files}picture-nagkasakit.webp`,
        question: 'Ano ang nangyayari sa isang lalaki kapag sinabing siya ay may “couvade syndrome”? ',
        fact: 'Ang lalaking may “couvade syndrome” ay…',
        answer: 'NAGLILIHI',
      },
    ],
  },
];
