import { tr } from '../lib/i18n.js';
export const sponsoredReels = [
  {
    id: "taster-reel",
    brand: "Taster",
    partnerName: "Taster",
    tagline: tr('Featured partner'),
    title: tr('Watch the latest from'),
    titleHighlight: "Taster",
    description:
      tr('Catch our newest promo reel and discover comfort food favorites, available to order on SmartMappia.'),
    reelUrl: "https://www.facebook.com/reel/1951260275808733",
    logo: "/brands/taster.png",
    active: true,
  },
];

export const activeSponsoredReel =
  sponsoredReels.find((promo) => promo.active) ?? null;
