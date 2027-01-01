"""Aisle of an ingredient, guessed from its French name. The household can correct it."""

import re
import unicodedata

OTHER = "Autres"
_KEYWORDS = {
    "Fruits et légumes": (
        "abricot, ail, ananas, artichaut, asperge, aubergine, avocat, banane, basilic, betterave, blette, brocoli, "
        "butternut, carotte, céleri, cerise, champignon, chou, chou-fleur, ciboulette, citron, citronnelle, "
        "clémentine, concombre, coriandre, courge, courgette, échalote, endive, épinard, fenouil, fève, figue, fraise, "
        "framboise, fruit, gingembre, haricot vert, herbe, kiwi, laitue, légume, mâche, mandarine, mangue, melon, "
        "menthe, mûre, myrtille, navet, oignon, orange, panais, pastèque, patate, patate douce, pêche, persil, "
        "petit pois, piment, poire, poireau, poivron, pomme, pomme de terre, potimarron, potiron, prune, radis, "
        "raisin, rhubarbe, romarin, roquette, rutabaga, salade, sauge, thym, tomate, topinambour"
    ),
    "Viandes et poissons": (
        "agneau, bacon, bar, bavette, boeuf, boudin, cabillaud, calamar, canard, chipolata, chorizo, colin, côtelette, "
        "crabe, crevette, dinde, dorade, escalope, gambas, jambon, lapin, lard, lardon, lieu, magret, merguez, moule, "
        "pintade, poisson, porc, poulet, rôti, saint-jacques, sardine, saucisse, saucisson, saumon, steak, thon, "
        "truite, veau, viande"
    ),
    "Frais": (
        "beurre, brie, burrata, camembert, chèvre, comté, crème, crème dessert, emmental, feta, fromage, gorgonzola, "
        "gruyère, halloumi, lait, margarine, mascarpone, mozzarella, oeuf, parmesan, pâte à pizza, pâte brisée, "
        "pâte feuilletée, pâte sablée, petit-suisse, raclette, reblochon, ricotta, roquefort, skyr, tofu, yaourt"
    ),
    "Boulangerie": "baguette, brioche, bun, croissant, pain, pita, tortilla, wrap",
    "Épicerie": (
        "amande, avoine, beurre de cacahuète, biscuit, blé, bouillon, boulgour, cacahuète, cacao, café, cannelle, "
        "câpre, céréale, chapelure, chocolat, concentré, confiture, conserve, cornichon, coulis, couscous, "
        "crème de coco, crème de marron, cumin, curcuma, curry, épice, farine, fécule, flocon, gnocchi, haricot, "
        "haricot blanc, haricot rouge, huile, ketchup, lait de coco, lentille, levure, maïs, maïzena, mayonnaise, "
        "miel, moutarde, noisette, noix, nouille, olive, pain de mie, paprika, pâte, pâte à tartiner, pâte de curry, "
        "pesto, pignon, pois cassé, pois chiche, poivre, polenta, purée de tomate, quinoa, riz, sauce, sel, semoule, "
        "sésame, sirop, spaghetti, sucre, tagliatelle, thé, tomate pelée, tomate séchée, vanille, vermicelle, vinaigre"
    ),
    "Boissons": "bière, cidre, eau, jus d'orange, jus de fruit, jus de pomme, limonade, rhum, soda, vin",
    "Surgelés": "glace, glaçon, sorbet, surgelé",
    "Hygiène et maison": (
        "couche, dentifrice, éponge, essuie-tout, gel douche, lessive, liquide vaisselle, mouchoir, papier aluminium, "
        "papier cuisson, papier toilette, sac poubelle, savon, shampoing"
    ),
}
AISLES = (*_KEYWORDS, OTHER)


def _words(name: str) -> tuple[str, ...]:
    """Lower case, without accents or plural marks."""
    plain = unicodedata.normalize("NFD", name.lower().replace("œ", "oe"))
    plain = "".join(letter for letter in plain if not unicodedata.combining(letter))
    return tuple(re.sub(r"[sx]$", "", word) if len(word) > 3 else word for word in re.findall(r"[a-z]+", plain))


_AISLE_OF = {_words(keyword): aisle for aisle, keywords in _KEYWORDS.items() for keyword in keywords.split(", ")}
_LONGEST = max(map(len, _AISLE_OF))
_FROZEN = _words("surgelé surgelée")


def guess_aisle(name: str) -> str:
    """The first known word decides ("coulis de tomate" is a coulis), with as many of the next ones as possible."""
    words = _words(name)
    if any(word in _FROZEN for word in words):
        return "Surgelés"
    for start in range(len(words)):
        for length in range(_LONGEST, 0, -1):
            if aisle := _AISLE_OF.get(words[start : start + length]):
                return aisle
    return OTHER
