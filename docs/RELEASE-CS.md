# SPARK V47 · vydání pro Cloudflare Pages

Aplikace má anglické rozhraní, české krizové kontakty a anglické pokyny pro uživatele mimo Česko. Je určená dospělým pro běžnou péči o duševní pohodu. Klinický účinek aplikace nebyl ověřen.

## Před veřejným sdílením

1. Připrav veřejné informace o provozovateli a soukromí. Uveď skutečný název, kontakt, účely a právní základy zpracování, příjemce, případná předání mimo EHP, lhůty uchování, práva lidí a postup pro stížnost. Zkontroluj nastavení logů, smluv a analytiky u hostingu. Uveď, že deník, lokální kopie a stažené zálohy jsou nešifrované. [Přehled GDPR pro provozovatele](https://europa.eu/youreurope/business/dealing-with-customers/data-protection/data-protection-gdpr/index_en.htm)
2. Nech podle cílových zemí posoudit GDPR, pravidla ukládání informací na zařízení a případné požadavky na zdravotnický software. Záleží i na tom, jak aplikaci prezentuješ. Při změně účelu na diagnostiku, prevenci nebo léčbu nemoci posuď klasifikaci před změnou produktu či reklamy. Viz [Evropská komise, MDCG 2019-11 rev.1](https://health.ec.europa.eu/medical-devices-sector/new-regulations/guidance-mdcg-endorsed-documents-and-other-guidance_en). Tento přehled nenahrazuje právní posouzení.
3. Potvrď práva k dodané grafice, názvu a zdrojovým souborům. Tento repozitář sám neurčuje licenci pro další šíření. U psychologického obsahu doporučuji kontrolu odborníkem. Ověř místní kontakty na pomoc podle [adresáře linek](https://findahelpline.com/countries/cz) a při každé aktualizaci je zkontroluj znovu. Při testu nevytáčej tísňová čísla.
4. Neslibuj léčbu deprese, měřitelnou změnu dopaminu, úplnou anonymitu ani zaručený výsledek. Nepřidávej měření obsahu zápisů, nahrávání obrazovek ani cílenou reklamu. Nepřijímej deníky a zálohy přes veřejné GitHub Issues.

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

- Na testovací adrese ověř HTTPS, návratový kód 200 pro kořen, `/sw.js` a `/assets/share.jpg`, kód 404 pro neznámou cestu a hlavičky z `_headers`. Ověř, že `/src/js/` ani `/tests/` nic nezpřístupní. V HTML zkontroluj absolutní adresu `og:image` a v aplikaci odkaz **Privacy & sources**.
- Na skutečném telefonu v Safari a Chromiu i v prohlížečích sítí X a Threads vyzkoušej pomoc, zastavení zvuku, návrat do rozepsaného záznamu, smazání, export a obnovu s fiktivními daty. Ověř ovládání klávesnicí, čtečku obrazovky a větší písmo. Otestuj druhé spuštění bez sítě. Soukromé a vestavěné prohlížeče mohou data ztratit. Doporuč otevření ve vlastním prohlížeči.
- Zachovej stabilní adresu. Mezi doménami se lokální data nepřenášejí. Před změnou domény nabídni čas na stažení úplné zálohy a ověř obnovu na nové adrese.
- Při regresi vrať v Pages poslední funkční nasazení včetně všech assetů. U první verze bez předchozího nasazení pozastav sdílení a oprav sestavení. Zavři všechny karty a znovu otevři web online kvůli výměně service workeru. Při řešení problémů nemaž úložiště s deníkem. Návrat webu neobnoví osobní data.

## Návrhy příspěvků

Za text doplň ověřenou adresu webu. Náhled je v [assets/share.jpg](../assets/share.jpg).

**X**

> Někdy stačí minuta pro sebe. Vytvořil jsem SPARK – krátké pauzy, jemné zvuky a osobní deník v prohlížeči. Zdarma, bez účtu, v angličtině. Pro každodenní pohodu. Nenahrazuje odbornou pomoc.

**Threads**

> SPARK jsem vytvořil pro chvíle, kdy má člověk plnou hlavu. Můžeš si vybrat minutovou pauzu, všimnout si zvuků kolem sebe nebo si zapsat pár slov. Kdykoli můžeš skončit.
>
> Aplikace je zdarma, v angličtině a bez účtu. Zápisy zůstávají v prohlížeči, proto používej vlastní zařízení. SPARK nenahrazuje terapii ani krizovou pomoc. V Česku se dospělí mohou obrátit na 116 123. V bezprostředním ohrožení volej 155 nebo 112.
