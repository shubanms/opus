// Opening the two apps OPUS works alongside.
//
// A web app cannot read another app's data, but on Android it can open one. An
// `intent:` link that no installed screen accepts falls through to the app's
// Play Store page, which has its own Open button.

export const APPS = {
  ohealth: {
    name: 'OHealth',
    android: 'intent://#Intent;package=com.heytap.health.international;end',
    web: 'https://play.google.com/store/apps/details?id=com.heytap.health.international',
  },
  myfitnesspal: {
    name: 'MyFitnessPal',
    android: 'intent://www.myfitnesspal.com/food/diary#Intent;scheme=https;package=com.myfitnesspal.android;end',
    web: 'https://www.myfitnesspal.com/food/diary',
  },
};

export function appLink(app, userAgent = navigator.userAgent) {
  return /Android/i.test(userAgent) ? APPS[app].android : APPS[app].web;
}
