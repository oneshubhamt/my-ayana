/**
 * The starter groups, each given by example things: what people commonly carry on a trip of a few
 * days or a stay of months, for a family, a trek, work, a wedding or a pilgrimage, in India and
 * abroad. They are examples to be near, not words to look up: a new thing joins the group whose
 * things it is nearest (grouping.ts), and your own things, under your own group names, come
 * before any of these. Written from what people pack, never from the test lines.
 */
export const STARTER_GROUPS: ReadonlyArray<readonly [group: string, examples: readonly string[]]> = [
    ["Clothing", [
        "clothes", "shirt", "t-shirt", "tee", "top", "blouse", "kurta", "kurti", "saree", "lehenga", "dupatta", "salwar", "churidar", "leggings", "jeans", "trousers", "pants", "shorts",
        "skirt", "dress", "nightwear", "pyjamas", "nightsuit", "nighty", "lungi", "dhoti", "underwear", "innerwear", "bra", "boxers", "vest", "socks", "stockings", "sweater", "cardigan",
        "hoodie", "jacket", "fleece", "down jacket", "thermals", "shawl", "stole", "muffler", "scarf", "gloves", "woollen cap", "beanie", "raincoat", "poncho", "blazer", "suit", "tie",
        "formal shirt", "sherwani", "swimsuit", "swimwear", "trunks", "track pants", "tracksuit", "gym clothes", "sports bra", "petticoat", "camisole", "jumper", "coat", "windcheater",
    ]],
    ["Footwear", [
        "walking shoes", "sports shoes", "school shoes", "ballet flats", "wedges", "stilettos", "kitten heels", "brogues", "oxfords", "derby shoes", "canvas shoes", "espadrilles", "ankle boots", "rain boots", "clogs", "mules", "paduka", "slides", "trekking sandals", "spare laces", "shoe horn", "shoe deodoriser", "shoe brush",
        "shoes", "sandals", "slippers", "chappals", "flip flops", "floaters", "sneakers", "running shoes", "hiking boots", "trekking shoes", "boots", "snow boots", "heels", "formal shoes",
        "loafers", "crocs", "kolhapuri", "juttis", "mojaris", "bathroom slippers", "gumboots", "water shoes", "shoe bag", "shoe polish", "insoles", "socks for shoes",
    ]],
    ["Toiletries", [
        "toiletries", "toothbrush", "brush", "toothpaste", "tongue cleaner", "floss", "mouthwash", "soap", "body wash", "shower gel", "shampoo", "conditioner", "hair oil", "comb", "hairbrush",
        "hair ties", "hair clips", "face wash", "cleanser", "moisturiser", "cold cream", "sunscreen", "lip balm", "deodorant", "perfume", "attar", "talcum powder", "razor", "shaving cream",
        "aftershave", "trimmer", "nail cutter", "tweezers", "cotton buds", "cotton pads", "makeup", "kajal", "lipstick", "foundation", "makeup remover", "sanitary pads", "tampons",
        "menstrual cup", "wet wipes", "tissues", "hand sanitiser", "towel", "face towel", "loofah", "mirror", "contact lens solution", "hair dryer", "body lotion", "vaseline", "bindi",
        "sindoor", "mehndi", "toiletry bag",
    ]],
    ["Medicines", [
        "medicines", "first aid kit", "paracetamol", "crocin", "dolo", "ibuprofen", "painkiller", "antacid", "digene", "eno", "ors", "electral", "antibiotics", "antiseptic cream", "dettol",
        "betadine", "savlon", "band aid", "bandage", "crepe bandage", "cotton roll", "thermometer", "cough syrup", "lozenges", "vicks", "balm", "moov", "volini", "eye drops", "ear drops",
        "nasal spray", "inhaler", "insulin", "glucometer", "bp machine", "vitamins", "multivitamin", "allergy tablets", "cetirizine", "motion sickness tablets", "avomine", "diamox",
        "loperamide", "mosquito repellent", "odomos", "prescription", "pill box", "hot water bag", "knee cap", "ointment", "gel", "cream for rash", "homeopathy", "ayurvedic medicine",
    ]],
    ["Electronics", [
        "electronics", "phone", "mobile", "phone charger", "charger", "charging cable", "usb cable", "type c cable", "lightning cable", "power bank", "travel adapter", "universal adapter",
        "extension board", "laptop", "laptop charger", "tablet", "ipad", "kindle", "earphones", "headphones", "earbuds", "airpods", "smartwatch", "fitness band", "camera", "camera battery",
        "lens", "memory card", "sd card", "hard disk", "pen drive", "card reader", "tripod", "selfie stick", "gopro", "drone", "bluetooth speaker", "mouse", "keyboard", "hotspot",
        "wifi dongle", "trimmer charger", "batteries", "torch", "headlamp", "hair straightener", "electric kettle", "router", "sim card",
    ]],
    ["Documents & money", [
        "documents", "passport", "visa", "tickets", "boarding pass", "itinerary", "hotel booking", "id card", "aadhaar", "pan card", "voter id", "driving licence", "rc book", "insurance",
        "travel insurance", "vaccination certificate", "permit", "photocopies", "passport photos", "wallet", "purse", "cash", "money", "coins", "atm card", "debit card", "credit card",
        "forex card", "currency", "cheque book", "keys", "house keys", "car keys", "office id", "student id", "visiting cards", "document pouch", "address list",
    ]],
    ["Books & stationery", [
        "textbook", "comics", "audiobook", "travel journal", "planner", "calendar", "pens", "gel pen", "fountain pen", "ink", "refill", "ruler", "geometry box", "calculator", "paper", "a4 sheets", "clipboard", "post-its", "tape for paper", "paper clips", "binder clips", "drawing book", "watercolours", "brushes for painting", "bookmark", "reading light", "dictionary", "map",
        "books", "book", "novel", "guidebook", "magazine", "kindle", "e-reader", "notebook", "diary", "journal", "pen", "pencil", "eraser", "sharpener", "highlighter", "markers",
        "sticky notes", "files", "folder", "notepad", "colours", "sketchbook", "crayons", "stapler", "scissors for paper", "glue stick", "envelopes", "religious book", "gita", "prayer book",
    ]],
    ["Food & snacks", [
        "food", "snacks", "dry fruits", "almonds", "cashews", "walnuts", "raisins", "dates", "anjeer", "figs", "pistachios", "makhana", "chikki", "biscuits", "cookies", "rusk", "namkeen",
        "chips", "bhujia", "mathri", "khakhra", "thepla", "theplas", "laddoo", "sweets", "chocolate", "energy bars", "protein bars", "instant noodles", "maggi", "poha", "upma mix", "oats",
        "muesli", "cereal", "bread", "peanut butter", "jam", "honey", "jaggery", "sugar", "salt", "pickle", "chutney", "masala", "spices", "tea", "tea bags", "coffee", "milk powder",
        "fruits", "apples", "bananas", "lemons", "ginger", "garlic", "rice", "dal", "atta", "ghee", "oil", "cheese", "juice", "tetra pack", "glucose biscuits", "electrolyte powder",
    ]],
    ["Bedding & linen", [
        "sheets", "fitted sheet", "flat sheet", "bedspread", "bolster", "bolster cover", "cushion", "cushion cover", "quilt cover", "blanket cover", "sleeping mat", "inflatable pillow", "camping pillow", "floor mattress", "air mattress", "chatai", "durrie", "table cloth", "napkins", "kitchen towel", "beach towel", "bathrobe",
        "bedding", "blanket", "quilt", "razai", "dohar", "comforter", "duvet", "bedsheet", "bed cover", "pillow", "pillow cover", "pillowcase", "mattress", "mattress topper",
        "sleeping bag", "sleeping bag liner", "travel pillow", "neck pillow", "bath towel", "hand towel", "towels", "mosquito net", "curtains", "eye mask", "ear plugs", "shawl for sleeping",
    ]],
    ["Kitchen", [
        "kitchen", "water bottle", "bottle", "copper bottle", "steel bottle", "flask", "thermos", "tumbler", "glass", "mug", "cup", "plate", "bowl", "spoon", "fork", "knife", "cutlery",
        "spork", "lunch box", "tiffin", "dabba", "containers", "pressure cooker", "pan", "kadai", "pot", "induction", "electric cooker", "spatula", "ladle", "chopping board", "peeler",
        "can opener", "kettle", "tea strainer", "dish soap", "scrubber", "matchbox", "lighter", "foil", "cling wrap", "zip lock containers", "water purifier", "filter bottle",
    ]],
    ["Accessories", [
        "reading glasses", "sunglasses case", "spectacle case", "contact lenses", "wristwatch", "smart ring", "pendant", "nose pin", "toe rings", "payal", "hair clip", "scrunchie", "headband", "dupatta pin", "safety pin for saree", "beret", "fedora", "baseball cap", "gloves for driving", "pocket square", "wallet chain", "sling purse", "fanny pack", "lanyard", "neck warmer", "ear muffs", "rain hat", "fan", "hand fan",
        "accessories", "sunglasses", "glasses", "spectacles", "watch", "jewellery", "earrings", "necklace", "bangles", "bracelet", "ring", "chain", "mangalsutra", "anklet", "hair band",
        "cap", "hat", "sun hat", "belt", "tie pin", "cufflinks", "umbrella", "handkerchief", "bandana", "buff", "mask", "face mask", "keychain", "brooch", "clutch",
    ]],
    ["Bags & organisers", [
        "cabin bag", "check-in bag", "travel bag", "hiking backpack", "school bag", "messenger bag", "camera bag", "toiletry pouch", "cosmetic pouch", "jewellery pouch", "cable organiser", "shoe pouch", "travel organiser", "compression bags", "vacuum bags", "zip pouches", "mesh bags", "drawstring bag", "foldable bag", "jhola", "potli", "travel wallet", "passport holder", "neck pouch", "bag tags", "tsa lock", "combination lock", "luggage strap", "luggage scale", "trolley bag",
        "bags", "backpack", "daypack", "rucksack", "suitcase", "trolley", "duffel bag", "sling bag", "handbag", "tote bag", "laptop bag", "packing cubes", "pouch", "ziplock bags",
        "plastic bags", "shopping bag", "laundry bag", "dry bag", "rain cover", "luggage lock", "padlock", "cable lock", "luggage tag", "money belt", "waist pouch", "garment bag", "carry bag",
    ]],
    ["Outdoors & sport", [
        "trekking stick", "sleeping bag for camping", "camping chair", "camping table", "hammock", "lantern", "camp light", "bear spray", "water filter", "purification tablets", "first aid for trek", "gaiter", "rain poncho for trek", "trekking gloves", "balaclava", "snow goggles", "skis", "snowboard", "ski gloves", "wetsuit", "surfboard", "kayak paddle", "dumbbells", "jump rope", "gym bag", "sports shoes for gym", "shin guards", "tennis racket", "shuttlecocks", "cricket ball", "cards for games", "board game", "kite", "sports bottle", "cooler box", "ice box", "picnic mat", "picnic basket", "bike lock", "bicycle pump",
        "trekking poles", "walking stick", "tent", "camping mat", "yoga mat", "headlamp", "compass", "whistle", "carabiner", "rope", "gaiters", "crampons", "ice axe", "microspikes",
        "binoculars", "swimming goggles", "swim cap", "life jacket", "snorkel", "fins", "cycling helmet", "helmet", "gym gloves", "skipping rope", "resistance band", "football", "badminton racket",
        "cricket bat", "frisbee", "hydration pack", "trekking bag", "camp stove", "fishing rod", "multi tool", "pocket knife",
    ]],
    ["Laundry & cleaning", [
        "liquid detergent", "detergent pods", "bar soap for clothes", "bleach", "starch", "drying rack", "laundry basket", "bucket", "mug for bathing", "scrub brush", "dishcloth", "sponge", "wipes for surfaces", "dustpan", "vacuum", "air freshener", "naphthalene balls", "insect spray", "hit spray", "cockroach gel", "rat trap", "shoe cleaner", "fabric spray", "steam iron", "ironing board",
        "detergent", "washing powder", "laundry soap", "fabric softener", "hangers", "clothes pegs", "clothesline", "laundry net", "stain remover", "lint roller", "iron", "travel iron",
        "sewing kit", "safety pins", "needle and thread", "cleaning cloth", "duster", "broom", "mop", "disinfectant", "toilet cleaner", "room freshener", "garbage bags", "phenyl",
    ]],
    ["Baby & kids", [
        "baby bath", "baby shampoo", "baby soap", "baby towel", "swaddle", "muslin cloth", "nappy cream", "diaper bag", "bottle sterilizer", "breast pump", "nursing cover", "baby monitor", "baby food maker", "sippy cup", "kids tablet", "kids headphones", "story books", "crayons for kids", "puzzle", "lego", "building blocks", "doll", "toy car", "rattle", "car seat", "high chair", "baby sling", "night light", "kids medicine", "gripe water",
        "diapers", "nappies", "baby wipes", "baby food", "formula", "feeding bottle", "sipper", "bib", "baby clothes", "baby blanket", "pacifier", "teether", "baby lotion", "baby powder",
        "rash cream", "stroller", "pram", "baby carrier", "toys", "soft toy", "colouring book", "kids snacks", "school books", "baby oil", "changing mat", "potty seat",
    ]],
    ["Gifts", [
        "gift box", "gift hamper", "gift wrap", "greeting card", "shagun", "cash envelope", "chocolate hamper", "perfume gift", "sweets for relatives", "local specialities", "pickle jars for family", "silk saree gift", "shawl gift", "photo frame", "showpiece", "idol", "rakhi", "holi colours", "diwali gifts", "eid gifts", "christmas presents", "birthday gift", "tirth prasad", "temple offerings", "flowers for puja", "rudraksha", "rosary", "mala", "kumkum", "haldi", "camphor", "kalash",
        "gifts", "presents", "sweets box", "mithai", "dry fruit box", "souvenirs", "shagun envelope", "gift for host", "chocolates box", "flowers", "return gifts", "wedding gift",
        "prasad", "puja items", "agarbatti", "diya", "coconut", "chunri", "offerings",
    ]],
];

/** The single words among the starter groups' things: words the reader knows ("backpack" is no "back pack"). */
export const STARTER_WORDS: ReadonlySet<string> = new Set(STARTER_GROUPS.flatMap(([, examples]) => examples.filter((example) => /^[a-z]+$/.test(example))));
