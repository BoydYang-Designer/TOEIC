/* homophones.js — 語音評分用的「同音不同字」清單（只放資料，不放程式）

   用途：念出來是同一個音，就該判對。辨識引擎聽到同音字時會隨機挑一種拼法（hear → here），
   只要兩個字在同一組，評分時就視為同一個字。
   ★ 以後要新增同音字，只改這個檔案（SK_HOMO_GROUPS），其他檔案都不用動。
   ★ 它被這些地方共用（評分只有一份：speechmatch.js 的 skCompare → skEq）：
       文章語音練習 speak.js、文章測驗 B／C 與單字測驗口說題 quizart.js／quiz.js、單字／片語念讀 pron.js、單字練習頁 practice.html

   載入順序：必須在 speechmatch.js 之前（daily.html、practice.html 都已加）。
   找不到這個檔案時 speechmatch.js 會用內建的小清單，評分仍然正常，只是放寬的字少一點。

   規則：
   ・每組第一個字是代表字；同一個字只能出現在一組（重複時以先出現的那組為準，並在 console 顯示警告）。
   ・只放單字（片語不處理），一律小寫。
   ・同一個拼法有兩種念法的字不要放（read、lead、record、present、route、bass…），否則會把念錯的也判對。
   ・不是「完全同音」的不要放（accept／except、affect／effect 母音不同，念錯就該判錯）。
   ・數字詞要寫阿拉伯數字（'2'、'4'、'1'、'8'）：評分前 one／two／four／eight 會先被轉成數字。
   ・縮寫（it's／its、you're／your、they're／their、who's／whose）不用放，speechmatch.js 另外處理。
   ・美式／英式拼法（canceled／cancelled、color／colour）是同一個字的兩種寫法、念法相同，辨識引擎可能回傳任一種，所以也放在這裡（見最後一區）。
     變化形要各自成一組（cancel 不用放，因為兩種拼法一樣；canceled／cancelled、canceling／cancelling 要分開放）。
   ・另外還有一條自動的路：vocab／extra_vocab 裡音標（IPA）完全相同、而且只有一種音標的單字，會自動互認，不必手動加；
     這份清單是補「其中一個字不在你的字庫裡」的情況。 */
const SK_HOMO_GROUPS = [
  /* ---- 數字詞：skRaw 會把 one／two／four／eight 轉成 1／2／4／8，所以代表字要寫阿拉伯數字（辨識引擎常把 to／for 直接寫成 2／4） ---- */
  ['2', 'to', 'too'], ['4', 'for', 'fore'], ['1', 'won'], ['8', 'ate'],
  /* ---- 最常被辨識引擎隨機挑拼法的 ---- */
  ['their', 'there'], ['by', 'buy', 'bye'], ['no', 'know'], ['write', 'right', 'rite'],
  ['hear', 'here'], ['see', 'sea'], ['be', 'bee'], ['i', 'eye'],
  ['in', 'inn'], ['would', 'wood'], ['which', 'witch'], ['wear', 'where'],
  ['weather', 'whether'], ['hour', 'our'], ['some', 'sum'], ['son', 'sun'],
  ['new', 'knew'], ['week', 'weak'], ['wait', 'weight'], ['way', 'weigh'],
  ['waist', 'waste'], ['whole', 'hole'], ['meet', 'meat'], ['piece', 'peace'],
  ['plane', 'plain'], ['sale', 'sail'], ['road', 'rode', 'rowed'], ['threw', 'through'],
  ['blew', 'blue'], ['heard', 'herd'], ['hair', 'hare'], ['hi', 'high'],
  ['die', 'dye'], ['dear', 'deer'], ['tail', 'tale'], ['tea', 'tee'],
  ['steal', 'steel'], ['stair', 'stare'], ['scene', 'seen'], ['role', 'roll'],
  ['rain', 'reign', 'rein'], ['real', 'reel'], ['pair', 'pear', 'pare'], ['pain', 'pane'],
  ['pail', 'pale'], ['night', 'knight'], ['not', 'knot'], ['made', 'maid'],
  ['mail', 'male'], ['main', 'mane'], ['loan', 'lone'], ['lessen', 'lesson'],
  ['heal', 'heel'], ['hall', 'haul'], ['guest', 'guessed'], ['great', 'grate'],
  ['groan', 'grown'], ['flour', 'flower'], ['flew', 'flu'], ['find', 'fined'],
  ['fair', 'fare'], ['feat', 'feet'], ['bear', 'bare'], ['beat', 'beet'],
  ['bored', 'board'], ['brake', 'break'], ['bread', 'bred'], ['cell', 'sell'],
  ['cellar', 'seller'], ['cent', 'scent', 'sent'], ['cents', 'scents'], ['chews', 'choose'],
  ['coarse', 'course'], ['core', 'corps'], ['crews', 'cruise'], ['days', 'daze'],
  ['dew', 'due'], ['earn', 'urn'], ['hay', 'hey'], ['higher', 'hire'],
  ['hoarse', 'horse'], ['holy', 'wholly'], ['knead', 'need'], ['knows', 'nose'],
  ['lain', 'lane'], ['miner', 'minor'], ['missed', 'mist'], ['mind', 'mined'],
  ['morning', 'mourning'], ['muscle', 'mussel'], ['none', 'nun'], ['pause', 'paws'],
  ['peak', 'peek'], ['peer', 'pier'], ['pray', 'prey'], ['raise', 'rays'],
  ['rap', 'wrap'], ['ring', 'wring'], ['rose', 'rows'], ['seam', 'seem'],
  ['sees', 'seas', 'seize'], ['sole', 'soul'], ['soar', 'sore'], ['stake', 'steak'],
  ['straight', 'strait'], ['tide', 'tied'], ['toe', 'tow'], ['vain', 'vane', 'vein'],
  ['war', 'wore'], ['warn', 'worn'], ['wail', 'whale'], ['whine', 'wine'],
  ['yolk', 'yoke'], ['band', 'banned'], ['bail', 'bale'], ['berth', 'birth'],
  ['boar', 'bore'], ['faze', 'phase'], ['flair', 'flare'], ['frees', 'freeze'],
  ['hoard', 'horde'], ['lapse', 'laps'], ['pour', 'pore'], ['praise', 'prays'],
  ['patience', 'patients'], ['presence', 'presents'], ['profit', 'prophet'], ['sealing', 'ceiling'],
  ['sweet', 'suite'], ['tacks', 'tax'], ['allowed', 'aloud'], ['sight', 'site', 'cite'],
  ['berry', 'bury'], ['beach', 'beech'], ['bridal', 'bridle'], ['chord', 'cord'],
  ['leased', 'least'], ['foul', 'fowl'], ['fir', 'fur'], ['flea', 'flee'],
  ['gait', 'gate'], ['genes', 'jeans'],
  /* ---- 多益常見（商務、旅遊、辦公室情境） ---- */
  ['complement', 'compliment'], ['complements', 'compliments'], ['complementary', 'complimentary'], ['principal', 'principle'], ['principals', 'principles'],
  ['stationary', 'stationery'], ['council', 'counsel'], ['overdue', 'overdo'], ['waive', 'wave'],
  ['lessor', 'lesser'], ['forward', 'foreword'], ['discreet', 'discrete'], ['cue', 'queue'],
  ['aisle', 'isle'], ['altar', 'alter'], ['bazaar', 'bizarre'], ['dual', 'duel'],
  ['gilt', 'guilt'], ['hangar', 'hanger'], ['idle', 'idol'], ['cache', 'cash'],
  ['censor', 'sensor'], ['cymbal', 'symbol'], ['incite', 'insight'], ['manner', 'manor'],
  ['medal', 'meddle'], ['metal', 'mettle'], ['naval', 'navel'], ['palate', 'palette', 'pallet'],
  ['pedal', 'peddle'], ['capital', 'capitol'], ['carat', 'carrot'], ['cereal', 'serial'],
  ['chili', 'chilly', 'chile'], ['colonel', 'kernel'], ['storey', 'story'], ['sundae', 'sunday'],
  ['licence', 'license'],
  /* ---- 美式／英式拼法（同一個字、念法相同；辨識引擎可能回傳任一種） ---- */
  /* 雙寫 l：美式單 l、英式雙 l（過去式、現在分詞各自成組） */
  ['canceled', 'cancelled'], ['canceling', 'cancelling'], ['traveled', 'travelled'], ['traveling', 'travelling'],
  ['traveler', 'traveller'], ['travelers', 'travellers'], ['labeled', 'labelled'], ['labeling', 'labelling'],
  ['modeled', 'modelled'], ['modeling', 'modelling'], ['fueled', 'fuelled'], ['fueling', 'fuelling'],
  ['counselor', 'counsellor'], ['jewelry', 'jewellery'], ['enrollment', 'enrolment'], ['fulfill', 'fulfil'],
  ['cancellation', 'cancelation'], ['cancellations', 'cancelations'],
  /* -or／-our */
  ['color', 'colour'], ['colors', 'colours'], ['favorite', 'favourite'], ['favorites', 'favourites'],
  ['neighbor', 'neighbour'], ['neighbors', 'neighbours'], ['behavior', 'behaviour'], ['honor', 'honour'],
  ['labor', 'labour'], ['harbor', 'harbour'], ['flavor', 'flavour'], ['humor', 'humour'],
  /* -er／-re */
  ['center', 'centre'], ['centers', 'centres'], ['theater', 'theatre'], ['meter', 'metre'],
  ['fiber', 'fibre'], ['liter', 'litre'],
  /* -ize／-ise */
  ['organize', 'organise'], ['organized', 'organised'], ['organization', 'organisation'], ['recognize', 'recognise'],
  ['realize', 'realise'], ['apologize', 'apologise'], ['authorize', 'authorise'], ['customize', 'customise'],
  ['finalize', 'finalise'], ['maximize', 'maximise'], ['minimize', 'minimise'], ['specialize', 'specialise'],
  /* 其他 */
  ['program', 'programme'], ['check', 'cheque'], ['gray', 'grey'], ['catalog', 'catalogue'],
  ['dialog', 'dialogue'], ['defense', 'defence'], ['offense', 'offence'], ['pretense', 'pretence'],
  ['plow', 'plough'], ['tire', 'tyre'], ['curb', 'kerb'], ['aluminum', 'aluminium'],
  ['analyze', 'analyse'], ['pajamas', 'pyjamas'], ['mold', 'mould'], ['skeptical', 'sceptical'],
];
