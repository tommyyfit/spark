# SPARK na Cloudflare Pages

## Nastavení projektu

V Cloudflare otevři **Workers & Pages**, vytvoř projekt **Pages** připojený ke GitHubu a vyber `tommyyfit/spark`. Použij samostatnou doménu nebo subdoménu, na které neběží jiné aplikace. Service worker používá kořen webu.

| Volba | Hodnota |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Root directory | kořen repozitáře |
| Build command | `python3 build.py` |
| Build output directory | `out` |
| `SITE_URL` | finální adresa včetně https, bez cesty a parametrů |
| `PRIVACY_URL` | plná veřejná HTTPS adresa informací o provozovateli, kontaktu a soukromí |

Obě proměnné jsou veřejné. Nedávej do nich tajné údaje. Bez `SITE_URL` používá sestavení při dostupnosti `CF_PAGES_URL`, což může být adresa konkrétního nasazení. Bez `PRIVACY_URL` se zobrazí jen obecné vysvětlení ukládání. Při změně nastavení spusť nové sestavení. Web nepotřebuje API, D1, přihlášení ani npm. Vypni dodatečné vkládání skriptů a analytiky do stránky.

[Statické weby na Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/) · [Hlavičky](https://developers.cloudflare.com/pages/configuration/headers/) · [Doručování a cache](https://developers.cloudflare.com/pages/configuration/serving-pages/)

## Kontrola nasazení a návrat

- Na testovací adrese ověř HTTPS, návratový kód 200 pro kořen, `/sw.js` a `/assets/share.jpg`, kód 404 pro neznámou cestu a hlavičky z `_headers`. Ověř, že `/src/js/` ani `/tests/` nic nezpřístupní. V HTML zkontroluj absolutní adresu `og:image` a v aplikaci odkaz **Privacy & evidence**.
- Na skutečném telefonu v Safari a Chromiu i v prohlížečích sítí X a Threads vyzkoušej pomoc, zastavení zvuku, návrat do rozepsaného záznamu, smazání, export a obnovu s fiktivními daty. Ověř ovládání klávesnicí, čtečku obrazovky a větší písmo. Otestuj druhé spuštění bez sítě. Soukromé a vestavěné prohlížeče mohou data ztratit. Doporuč otevření ve vlastním prohlížeči.
- Zachovej stabilní adresu. Mezi doménami se lokální data nepřenášejí. Před změnou domény nabídni čas na stažení úplné zálohy a ověř obnovu na nové adrese.
- Při regresi vrať v Pages poslední funkční nasazení včetně všech assetů. U první verze bez předchozího nasazení pozastav sdílení a oprav sestavení. Zavři všechny karty a znovu otevři web online kvůli výměně service workeru. Při řešení problémů nemaž úložiště s deníkem. Návrat webu neobnoví osobní data.
