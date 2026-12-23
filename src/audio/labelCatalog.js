export const label = {
  name: 'Zolotaya Orda',
  email: 'goldenhordesounds@gmail.com',
  beatport: 'https://www.beatport.com/label/zolotaya-orda/77427',
  traxsource: 'https://www.traxsource.com/label/45124/zolotaya-orda',
  soundcloud: 'https://soundcloud.com/zolotayaordamusic',
  genres: ['Organic House', 'Downtempo', 'Electronica', 'Deep House', 'Afro House']
};

export const feature = {
  title: 'Dream & Fly',
  series: 'Golden Horde Warriors 008',
  date: '4 February 2019',
  url: label.soundcloud + '/dream-fly-golden-horde-warriors-008'
};

export const releases = [
  ['Magical Forest', 'Pluzhnik'],
  ['Stay Love', 'Krachun'],
  ['Feel so Good', 'Pluzhnik'],
  ['Net', 'Lilova', 'https://www.beatport.com/release/net/4938705'],
  ['Lava Surfing', 'Sanjee'],
  ['Bongo', 'Raggi Luminosi'],
  ['Queen L', 'Der EVA'],
  ['Tigrinya', 'Kaöb'],
  ['Paraziteggio', 'Hatewax, La Mron'],
  ['Anomaly Analysis', 'Bajjo'],
  ['Orbital Conversations 2.0', 'Artur Kasatsky'],
  ['Mira Slava', 'Lomandeep', 'https://www.beatport.com/release/4007507/4007507'],
  ['Aztec', 'VadimoooV'],
  ['Dance on Mars', 'Pluzhnik'],
  ['Waldliebe', 'Woala'],
  ['Tangerine Dreams', 'Akabu, Wassim Younes'],
  ['3 Years Behind', 'Various artists'],
  ['Lungo', 'David Petros'],
  ['Il Rito', 'Slowfud'],
  ['Mesmerizing Sky', 'Antias, Dancemilkdance'],
  ['2 Years Behind', 'Various artists', 'https://www.beatport.com/release/2-years-behind/3259321'],
  ['1 Year Behind', 'Various artists', 'https://www.beatport.com/release/1-year-behind/2833381']
].map(([title, artist, url]) => ({ title, artist, url }));
