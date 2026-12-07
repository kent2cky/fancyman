// Site configuration. This is the only file you need to edit when you connect the Google Sheet.
//
// 1. Import sheet/fancyman-products-template.xlsx into Google Sheets (see README.md).
// 2. File > Share > Publish to web: publish each tab (Products, Variants, Settings) as "Comma-separated values (.csv)".
// 3. Paste the three links below. Leave a link empty to use the sample file in data/ instead.

export const CONFIG = {
  sheet: {
    products: '', // e.g. 'https://docs.google.com/spreadsheets/d/e/2PACX-.../pub?gid=0&single=true&output=csv'
    variants: '',
    settings: '',
  },

  // Used when the sheet cannot be reached and nothing has been saved in the browser yet.
  fallback: {
    products: 'data/products.csv',
    variants: 'data/variants.csv',
    settings: 'data/settings.csv',
  },

  // How long (milliseconds) to wait for Google before showing the last saved copy.
  timeoutMs: 8000,

  currencySymbol: '₦',
};
