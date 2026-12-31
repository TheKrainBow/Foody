from decimal import Decimal

from app.shopping import Item, Serving, shopping_list


def dish(recipe, servings, eaters, *items):
    return Serving(recipe, servings, eaters, tuple(Item(n, Decimal(str(q)), u, *a) for n, q, u, *a in items))


def quantities(*dishes):
    return [(line.name, line.quantity, line.unit) for line in shopping_list(list(dishes))]


def test_quantity_follows_eaters():
    assert quantities(dish("Quiche", 6, 2, ("Farine", 300, "g"))) == [("Farine", 100, "g")]


def test_same_ingredient_is_summed_with_its_sources():
    lines = shopping_list(
        [dish("Quiche", 4, 4, ("Farine", 200, "g")), dish("Crêpes", 4, 4, (" farine ", 100, "g", "Épicerie"))]
    )
    assert len(lines) == 1
    assert (lines[0].quantity, lines[0].unit, lines[0].aisle) == (300, "g", "Épicerie")
    assert lines[0].sources == {"Quiche": 200, "Crêpes": 100}


def test_absent_member_and_other_dish():
    # 4 members, Mathieu absent, another dish for Zoé.
    assert quantities(dish("Omelette", 1, 2, ("Œufs", 2, "piece")), dish("Spaghettis", 1, 1, ("Pâtes", 100, "g"))) == [
        ("Œufs", 4, "piece"),
        ("Pâtes", 100, "g"),
    ]


def test_dish_without_eater_adds_nothing():
    assert quantities(dish("Quiche", 4, 0, ("Farine", 200, "g"))) == []


def test_compatible_units_are_converted_others_stay_apart():
    assert quantities(
        dish("A", 1, 1, ("Farine", 1, "kg"), ("Lait", 50, "cl"), ("Tomates", 2, "piece")),
        dish("B", 1, 1, ("Farine", 250, "g"), ("Lait", 1, "l"), ("Tomates", 300, "g")),
    ) == [("Farine", 1.25, "kg"), ("Lait", 1.5, "l"), ("Tomates", 2, "piece"), ("Tomates", 300, "g")]


def test_pieces_are_rounded_up_once_on_the_total():
    third = ("Œufs", 1, "piece")
    assert quantities(dish("A", 3, 1, third), dish("B", 3, 2, third)) == [("Œufs", 1, "piece")]
    assert quantities(dish("A", 3, 7, third)) == [("Œufs", 3, "piece")]


def test_same_recipe_twice_in_the_week():
    quiche = dish("Quiche", 4, 2, ("Farine", 200, "g"))
    assert shopping_list([quiche, quiche])[0].sources == {"Quiche": 200}


def test_different_words_are_not_merged():
    assert len(quantities(dish("A", 1, 1, ("Pâte", 1, "piece"), ("Pâtes", 1, "piece"), ("Pâté", 1, "piece")))) == 3
