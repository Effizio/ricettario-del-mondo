/* CONSERVAZIONE — pacchetto 2: nuove schede, segni di deterioramento e regole aggiuntive */
window.DB = window.DB || {};
DB.conservazione = (DB.conservazione || []).concat([
{id:"formaggi-molli",nome:"Formaggi molli ed erborinati (gorgonzola, brie, taleggio, stracchino)",emoji:"🧀",gruppo:"Uova e latticini",frigo:"Aperti 3–7 giorni, avvolti in carta per alimenti",freezer:"Sconsigliato (cambiano consistenza); ok per usarli cotti",dispensa:"Mai",dove:"Ripiani centrali, in contenitore chiuso",consigli:"Sono tra gli alimenti più a rischio Listeria, che cresce anche in frigorifero. In gravidanza consumali solo se cotti fino a fumare.",segni:"Odore di ammoniaca forte, muffe diverse da quella tipica (es. rosa, nera o pelosa), crosta viscida.",rischi:["listeria"]},
{id:"germogli",nome:"Germogli (soia, alfalfa, ravanello)",emoji:"🌱",gruppo:"Frutta e verdura",frigo:"1–2 giorni, sempre sotto 5 °C",freezer:"No",dispensa:"No",dove:"Cassetto delle verdure",consigli:"Crescono in condizioni calde e umide ideali anche per i batteri: per bambini, anziani, donne in gravidanza e persone fragili consumali solo cotti.",segni:"Odore acido o di muffa, aspetto viscido, punte scure.",rischi:["ecoli","salmonella","listeria"]},
{id:"frutta-tagliata",nome:"Frutta tagliata (melone, anguria, macedonie)",emoji:"🍉",gruppo:"Frutta e verdura",frigo:"1–2 giorni coperta",freezer:"A pezzi per frullati: 6 mesi",dispensa:"Massimo 2 ore",dove:"Ripiani centrali, coperta",consigli:"Lava la buccia di meloni e angurie prima di tagliarli: il coltello porta all'interno i batteri della superficie.",segni:"Odore fermentato, liquido sul fondo, parti molli o con muffa.",rischi:["listeria","salmonella"]},
{id:"scatolame",nome:"Cibi in scatola e in vetro (industriali)",emoji:"🥫",gruppo:"Dispensa",frigo:"Aperti: travasati in contenitore, 2–4 giorni",freezer:"Il contenuto, travasato: 2–3 mesi",dispensa:"Chiusi: fino alla data indicata (spesso anni)",dove:"Luogo fresco e asciutto",consigli:"Una volta aperta la lattina, non conservare il cibo nella latta: trasferiscilo in vetro o plastica alimentare.",segni:"Lattina bombata, ammaccata sulle giunture, arrugginita; coperchio che non fa 'clic'; schiuma, odore anomalo o getto all'apertura. Buttala senza assaggiare.",rischi:["clostridium-botulinum"]},
{id:"salse-maionese",nome:"Salse (maionese, ketchup, senape, sughi pronti)",emoji:"🥣",gruppo:"Cibi cotti",frigo:"Maionese casalinga 1 giorno · industriale aperta 1–2 mesi · sughi pronti aperti 3–5 giorni",freezer:"Sughi di pomodoro e ragù: 3–6 mesi · maionese no",dispensa:"Chiuse: fino alla data; aperte: quasi tutte in frigo (leggi l'etichetta)",dove:"Sportello del frigo (salse industriali) o ripiani (casalinghe)",consigli:"Non prelevare la salsa con un cucchiaio già usato. La maionese fatta in casa va preparata con uova freschissime o pastorizzate.",segni:"Separazione evidente, odore rancido o acido, muffe sotto il coperchio.",rischi:["salmonella","staphylococcus"]},
{id:"brodi-sughi",nome:"Brodi, sughi e ragù fatti in casa",emoji:"🍲",gruppo:"Cibi cotti",frigo:"3 giorni (il brodo sgrassato fino a 3–4)",freezer:"3–6 mesi in porzioni",dispensa:"No: raffreddali in fretta",dove:"Ripiani centrali in contenitori bassi",consigli:"Le grandi pentole si raffreddano lentamente: dividi in contenitori piccoli o raffredda in acqua e ghiaccio prima del frigo. Riporta a bollore prima di consumare.",segni:"Odore acido, bollicine, patina o muffe in superficie.",rischi:["clostridium-perfringens","bacillus-cereus"]},
{id:"dolci-crema",nome:"Dolci con crema, panna o uova crude (tiramisù, bignè, torte farcite)",emoji:"🍰",gruppo:"Cibi cotti",frigo:"1–2 giorni (tiramisù con uova crude: 24 ore)",freezer:"Tiramisù e semifreddi: 1–2 mesi · creme pasticcere no",dispensa:"Mai oltre 1 ora, soprattutto d'estate",dove:"Ripiani centrali, coperti",consigli:"Le creme vanno raffreddate rapidamente con pellicola a contatto. Nei buffet estivi riporta i dolci in frigo subito dopo il servizio.",segni:"Odore acido, crema liquida o separata, panna che sa di formaggio.",rischi:["salmonella","staphylococcus","listeria"]},
{id:"gelato",nome:"Gelato",emoji:"🍦",gruppo:"Uova e latticini",frigo:"No",freezer:"Aperto 1–2 mesi a -18 °C · artigianale 1–2 settimane",dispensa:"No",dove:"Fondo del freezer, non sullo sportello",consigli:"Non ricongelare il gelato sciolto: la consistenza peggiora e i batteri possono moltiplicarsi.",segni:"Cristalli di ghiaccio grossi, consistenza gommosa, odori di freezer.",rischi:["listeria"]},
{id:"latte-infanzia",nome:"Latte in polvere per lattanti e pappe",emoji:"🍼",gruppo:"Uova e latticini",frigo:"Latte ricostituito: usalo subito; se preparato in anticipo al massimo 24 ore in frigo",freezer:"Latte materno: 3–6 mesi",dispensa:"Polvere aperta: circa 1 mese (vedi confezione), barattolo ben chiuso",dove:"Latte materno in fondo al frigo, non sullo sportello",consigli:"L'OMS raccomanda di preparare il latte in polvere con acqua ad almeno 70 °C, raffreddare e consumare subito. Butta gli avanzi del biberon. Segui sempre le indicazioni del pediatra.",segni:"Grumi, odore anomalo, polvere umida.",rischi:["cronobacter","salmonella"]},
{id:"acqua-bevande",nome:"Acqua, succhi e bevande aperte",emoji:"🥤",gruppo:"Dispensa",frigo:"Succhi freschi 1–2 giorni · confezionati aperti 5–7 giorni · acqua aperta pochi giorni",freezer:"Succhi: 6 mesi",dispensa:"Chiuse: al riparo dalla luce e dal sole (non in auto)",dove:"Sportello del frigo",consigli:"Non bere dalla bottiglia se deve durare più giorni: la saliva la contamina. Le bottiglie di plastica non vanno lasciate al sole.",segni:"Gusto alterato, bollicine in bevande non gassate, torbidità.",rischi:[]}
]);

/* Come capire se è da buttare — per le schede del pacchetto 1 */
DB.consSegni = {
"carne-cruda":"Odore acido o sgradevole, superficie appiccicosa o viscida, colore grigio-verdastro.",
"carne-macinata":"Odore acido, colore grigio anche all'interno, consistenza pastosa e appiccicosa.",
"salumi":"Fette viscide o lucide in modo anomalo, odore acido, muffe (sugli affettati; la muffa bianca sulla pelle del salame intero è normale).",
"pesce-fresco":"Odore forte di ammoniaca, occhi opachi e infossati, branchie marroni, carne molle che non torna su se premuta.",
"molluschi":"Gusci rotti o aperti che non si chiudono, odore sgradevole; dopo la cottura: quelli rimasti chiusi.",
"uova":"Odore sulfureo all'apertura, albume molto acquoso o rosato. La prova dell'acqua (l'uovo vecchio galleggia) indica l'età, non la sicurezza.",
"latte":"Odore e sapore acido, grumi, consistenza densa.",
"latticini-freschi":"Odore acido o di lievito, consistenza viscida, muffe, liquido torbido (mozzarella).",
"formaggi-stagionati":"Muffe estese o in profondità, odore di ammoniaca molto forte, pasta molle e viscida.",
"burro":"Odore e sapore rancido, colore più scuro in superficie.",
"verdura-fresca":"Parti molli, viscide o con muffa, odore sgradevole. Le patate verdi o germogliate vanno scartate.",
"verdura-foglia":"Foglie viscide, scure o con odore di marcio. Le insalate in busta gonfie vanno buttate.",
"patate-cipolle":"Patate verdi, molli o con lunghi germogli; cipolle molli, ammuffite o con odore forte.",
"funghi":"Viscidi, scuri, molli o con odore sgradevole.",
"frutta":"Muffa, parti molli e fermentate, odore alcolico.",
"frutta-tropicale":"Polpa nera e fermentata, muffa vicino al picciolo.",
"agrumi":"Muffa verde-blu (Penicillium), buccia molle o raggrinzita.",
"frutti-bosco":"Muffa grigia anche su pochi frutti: scarta quelli intorno; succo sul fondo, odore fermentato.",
"erbe-fresche":"Foglie nere, viscide o ammuffite.",
"pane":"Muffa: butta tutta la pagnotta, le ife si estendono oltre la parte visibile.",
"cereali-secchi":"Farfalline o vermetti, odore di muffa o rancido, grumi.",
"legumi":"Cotti: odore acido, bollicine. Secchi: forellini o insetti.",
"frutta-secca":"Sapore rancido o amaro, muffe (rischio aflatossine): butta senza assaggiare altro.",
"olio":"Odore e sapore di rancido o di 'vernice'.",
"dispensa-secca":"Insetti, umidità, odore anomalo; il cioccolato con patina bianca è ancora buono (è burro di cacao o zucchero affiorato).",
"spezie":"Perdita di colore e profumo (non pericolose, solo meno aromatiche); grumi da umidità.",
"avanzi-cotti":"Odore acido, bollicine, muffe, patina viscida. Nel dubbio butta: molte tossine non si vedono né si sentono.",
"riso-pasta-cotti":"Odore acido o consistenza viscida. Il riso cotto lasciato fuori per ore va buttato anche se sembra normale.",
"conserve-casalinghe":"Coperchio bombato o che non fa 'clic', liquido torbido, bollicine, schiuma, odore anomalo. Buttale senza assaggiare.",
"surgelati":"Confezioni con blocchi di ghiaccio (scongelate e ricongelate), bruciature da freddo, odori."
};

DB.regole = (DB.regole || []).concat([
{t:"Ricongelare: si può?",e:"🔁",x:"Un alimento crudo scongelato in frigorifero può essere cotto e poi ricongelato. Non ricongelare un alimento crudo già scongelato senza cuocerlo, né cibi scongelati a temperatura ambiente."},
{t:"Sottovuoto",e:"🫙",x:"Il sottovuoto allunga la conservazione ma non sostituisce il frigorifero: senza aria possono crescere batteri come il botulino. Conserva sempre in frigo i sottovuoto freschi."},
{t:"Microonde",e:"📡",x:"Scalda in modo non uniforme: mescola a metà, copri il cibo e lascia riposare 1–2 minuti perché il calore si distribuisca. Usa solo contenitori adatti al microonde."},
{t:"Pulire il frigorifero",e:"🧽",x:"Una volta al mese lava ripiani e cassetti con acqua calda e detergente, risciacqua e asciuga. Elimina subito i liquidi versati, soprattutto quelli di carne e pesce crudi."},
{t:"Picnic, pranzo al sacco e spesa",e:"🧺",x:"Usa borse termiche con siberini, metti per ultimi nel carrello i surgelati e i freschi, non lasciare la spesa in auto. In estate i cibi deperibili fuori dal frigo vanno consumati entro 1 ora."}
]);
