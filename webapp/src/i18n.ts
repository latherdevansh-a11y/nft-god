import type { LanguageCode } from './types';

export interface Translations {
  nav: {
    deal: string;
    wallets: string;
    leaders: string;
    profile: string;
  };
  leaders: {
    title: string;
    subtitle: string;
    allTime: string;
    month: string;
    week: string;
    starsSent: string;
    deals: string;
    yourRank: string;
    you: string;
    rankingTitle: string;
  };
  deal: {
    title: string;
    selling: string;
    buying: string;
    description: string;
    seller: string;
    buyer: string;
    you: string;
    created: string;
    completedStamp: string;
    activeStamp: string;
    cancelledStamp: string;
    newDeal: string;
    switchDeal: string;
    markComplete: string;
    markCancel: string;
    reopenDeal: string;
    createTitle: string;
    itemLabel: string;
    amountLabel: string;
    currencyLabel: string;
    counterpartyLabel: string;
    submitCreate: string;
  };
  wallets: {
    title: string;
    balance: string;
    notBound: string;
    topUp: string;
    withdraw: string;
    payoutDetails: string;
    bankCard: string;
    notSpecified: string;
    swipeHint: string;
    topUpTitle: string;
    withdrawTitle: string;
    amount: string;
    destination: string;
    confirmTopUp: string;
    confirmWithdraw: string;
    payoutTitle: string;
    method: string;
    cardOrWallet: string;
    save: string;
    available: string;
    sandboxNote: string;
  };
  profile: {
    title: string;
    tradingVolume: string;
    flip: string;
    flipBack: string;
    transactions: string;
    languages: string;
    balances: string;
    hideZero: string;
    dealStats: string;
    successful: string;
    completed: string;
    cancelled: string;
    total: string;
    exchangeRates: string;
    memberSince: string;
    cardId: string;
    chooseSkin: string;
    chooseLanguage: string;
    noTransactions: string;
    copied: string;
    verifiedEscrow: string;
    previewBadge: string;
    liveTelegram: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    nav: { deal: 'Deals', wallets: 'Wallets', leaders: 'Leaders', profile: 'Profile' },
    leaders: {
      title: 'Leaders',
      subtitle: 'Top traders ranked by Stars sent',
      allTime: 'All Time',
      month: 'Month',
      week: 'Week',
      starsSent: 'Stars sent',
      deals: 'deals',
      yourRank: 'Your position',
      you: 'YOU',
      rankingTitle: 'Global Ranking',
    },
    deal: {
      title: 'Deal',
      selling: 'Selling',
      buying: 'Buying',
      description: 'DESCRIPTION',
      seller: 'SELLER',
      buyer: 'BUYER',
      you: 'YOU',
      created: 'Created',
      completedStamp: 'COMPLETED',
      activeStamp: 'IN ESCROW',
      cancelledStamp: 'CANCELLED',
      newDeal: 'Create Deal',
      switchDeal: 'Switch deal',
      markComplete: 'Complete',
      markCancel: 'Cancel',
      reopenDeal: 'Reopen',
      createTitle: 'Create Deal',
      itemLabel: 'Title / Item',
      amountLabel: 'Amount',
      currencyLabel: 'Currency',
      counterpartyLabel: 'Counterparty @handle (optional)',
      submitCreate: 'Create Deal',
    },
    wallets: {
      title: 'My Wallets',
      balance: 'BALANCE',
      notBound: 'Not bound',
      topUp: 'Top Up',
      withdraw: 'Withdraw',
      payoutDetails: 'Payout details',
      bankCard: 'Bank card',
      notSpecified: 'Not specified',
      swipeHint: 'Swipe or drag cards',
      topUpTitle: 'Top Up',
      withdrawTitle: 'Withdraw',
      amount: 'Amount',
      destination: 'Destination (optional)',
      confirmTopUp: 'Add Funds',
      confirmWithdraw: 'Withdraw Funds',
      payoutTitle: 'Edit Payout Details',
      method: 'Payout method',
      cardOrWallet: 'Card number / Wallet address',
      save: 'Save Details',
      available: 'Available',
      sandboxNote: 'Balances sync with your account.',
    },
    profile: {
      title: 'Profile',
      tradingVolume: 'TRADING VOLUME',
      flip: 'Flip',
      flipBack: 'Front',
      transactions: 'Transactions',
      languages: 'Languages',
      balances: 'Balances',
      hideZero: 'Hide Zero',
      dealStats: 'Deal Statistics',
      successful: 'Active',
      completed: 'Completed',
      cancelled: 'Cancelled',
      total: 'Total',
      exchangeRates: 'Exchange Rates',
      memberSince: 'MEMBER SINCE',
      cardId: 'VAULT ID',
      chooseSkin: 'Card Theme',
      chooseLanguage: 'Select Language',
      noTransactions: 'No transactions yet.',
      copied: 'Copied',
      verifiedEscrow: 'Protected Escrow',
      previewBadge: 'Web Preview',
      liveTelegram: 'Telegram Live',
    },
  },
  hi: {
    nav: { deal: 'डील्स', wallets: 'वॉलेट', leaders: 'लीडर्स', profile: 'प्रोफ़ाइल' },
    leaders: {
      title: 'लीडर्स',
      subtitle: 'भेजे गए स्टार्स के अनुसार टॉप ट्रेडर्स',
      allTime: 'ऑल टाइम',
      month: 'महीना',
      week: 'सप्ताह',
      starsSent: 'स्टार्स भेजे',
      deals: 'डील्स',
      yourRank: 'आपकी रैंक',
      you: 'आप',
      rankingTitle: 'ग्लोबल रैंकिंग',
    },
    deal: {
      title: 'डील',
      selling: 'सेल',
      buying: 'खरीद',
      description: 'विवरण',
      seller: 'सेलर',
      buyer: 'बायर',
      you: 'आप',
      created: 'बनाया गया',
      completedStamp: 'पूरा हुआ',
      activeStamp: 'एस्क्रो में',
      cancelledStamp: 'रद्द',
      newDeal: 'डील बनाएँ',
      switchDeal: 'डील बदलें',
      markComplete: 'पूरा करें',
      markCancel: 'रद्द करें',
      reopenDeal: 'दोबारा खोलें',
      createTitle: 'डील बनाएँ',
      itemLabel: 'आइटम नाम',
      amountLabel: 'राशि',
      currencyLabel: 'करेंसी',
      counterpartyLabel: 'सामने वाला @handle',
      submitCreate: 'डील बनाएँ',
    },
    wallets: {
      title: 'मेरे वॉलेट',
      balance: 'बैलेंस',
      notBound: 'लिंक नहीं है',
      topUp: 'टॉप अप',
      withdraw: 'निकासी',
      payoutDetails: 'पेआउट विवरण',
      bankCard: 'बैंक कार्ड',
      notSpecified: 'दर्ज नहीं',
      swipeHint: 'कार्ड स्वाइप या ड्रैग करें',
      topUpTitle: 'टॉप अप',
      withdrawTitle: 'निकासी',
      amount: 'राशि',
      destination: 'पता (वैकल्पिक)',
      confirmTopUp: 'जोड़ें',
      confirmWithdraw: 'निकालें',
      payoutTitle: 'पेआउट विवरण बदलें',
      method: 'पेआउट माध्यम',
      cardOrWallet: 'कार्ड नंबर / वॉलेट पता',
      save: 'सेव करें',
      available: 'उपलब्ध',
      sandboxNote: 'बैलेंस आपके अकाउंट के साथ सिंक रहता है।',
    },
    profile: {
      title: 'प्रोफ़ाइल',
      tradingVolume: 'ट्रेडिंग वॉल्यूम',
      flip: 'पलटें',
      flipBack: 'आगे',
      transactions: 'लेन-देन',
      languages: 'भाषा',
      balances: 'बैलेंस',
      hideZero: 'जीरो छुपाएँ',
      dealStats: 'डील आँकड़े',
      successful: 'सक्रिय',
      completed: 'पूर्ण',
      cancelled: 'रद्द',
      total: 'कुल',
      exchangeRates: 'एक्सचेंज रेट्स',
      memberSince: 'सदस्य तिथि',
      cardId: 'वॉल्ट आईडी',
      chooseSkin: 'कार्ड थीम',
      chooseLanguage: 'भाषा चुनें',
      noTransactions: 'कोई लेन-देन नहीं।',
      copied: 'कॉपी हो गया',
      verifiedEscrow: 'सुरक्षित एस्क्रो',
      previewBadge: 'वेब प्रीव्यू',
      liveTelegram: 'टेलीग्राम लाइव',
    },
  },
  ru: {
    nav: { deal: 'Сделки', wallets: 'Кошельки', leaders: 'Лидеры', profile: 'Профиль' },
    leaders: {
      title: 'Лидеры',
      subtitle: 'Топ трейдеров по отправленным звёздам',
      allTime: 'За всё время',
      month: 'Месяц',
      week: 'Неделя',
      starsSent: 'звёзд',
      deals: 'сделок',
      yourRank: 'Ваше место',
      you: 'ВЫ',
      rankingTitle: 'Рейтинг участников',
    },
    deal: {
      title: 'Сделка',
      selling: 'Продажа',
      buying: 'Покупка',
      description: 'ОПИСАНИЕ',
      seller: 'ПРОДАВЕЦ',
      buyer: 'ПОКУПАТЕЛЬ',
      you: 'ВЫ',
      created: 'Создана',
      completedStamp: 'ЗАВЕРШЕНА',
      activeStamp: 'В ЭСКРОУ',
      cancelledStamp: 'ОТМЕНЕНА',
      newDeal: 'Создать сделку',
      switchDeal: 'Сменить сделку',
      markComplete: 'Завершить',
      markCancel: 'Отменить',
      reopenDeal: 'Открыть',
      createTitle: 'Создать сделку',
      itemLabel: 'Название / товар',
      amountLabel: 'Сумма',
      currencyLabel: 'Валюта',
      counterpartyLabel: 'Контрагент @handle',
      submitCreate: 'Создать сделку',
    },
    wallets: {
      title: 'Мои кошельки',
      balance: 'БАЛАНС',
      notBound: 'Не привязано',
      topUp: 'Пополнить',
      withdraw: 'Вывести',
      payoutDetails: 'Реквизиты вывода',
      bankCard: 'Банковская карта',
      notSpecified: 'Не указано',
      swipeHint: 'Листайте карты свайпом',
      topUpTitle: 'Пополнение',
      withdrawTitle: 'Вывод',
      amount: 'Сумма',
      destination: 'Куда (необязательно)',
      confirmTopUp: 'Пополнить',
      confirmWithdraw: 'Вывести',
      payoutTitle: 'Реквизиты выплаты',
      method: 'Способ вывода',
      cardOrWallet: 'Номер карты / кошелёк',
      save: 'Сохранить',
      available: 'Доступно',
      sandboxNote: 'Балансы синхронизируются с вашим аккаунтом.',
    },
    profile: {
      title: 'Профиль',
      tradingVolume: 'ОБЪЁМ СДЕЛОК',
      flip: 'Оборот',
      flipBack: 'Лицо',
      transactions: 'Операции',
      languages: 'Язык',
      balances: 'Балансы',
      hideZero: 'Скрыть нули',
      dealStats: 'Статистика сделок',
      successful: 'Активные',
      completed: 'Завершено',
      cancelled: 'Отменено',
      total: 'Всего',
      exchangeRates: 'Курсы валют',
      memberSince: 'С НАМИ С',
      cardId: 'ID КАРТЫ',
      chooseSkin: 'Стиль карты',
      chooseLanguage: 'Выберите язык',
      noTransactions: 'Пока нет операций.',
      copied: 'Скопировано',
      verifiedEscrow: 'Защита эскроу',
      previewBadge: 'Веб-просмотр',
      liveTelegram: 'Telegram Live',
    },
  },
};

export const LANGUAGE_META: { code: LanguageCode; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', short: 'HI' },
  { code: 'ru', label: 'Русский', short: 'RU' },
];
