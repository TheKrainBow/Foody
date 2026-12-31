"""household recipes weeks"""

import sqlalchemy as sa
from alembic import op

revision = '20261231_0002'
down_revision = '20261231_0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('households',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('invitations',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('household_id', sa.String(), nullable=False),
    sa.Column('user_id', sa.String(), nullable=False),
    sa.Column('invited_by_id', sa.String(), nullable=False),
    sa.ForeignKeyConstraint(['household_id'], ['households.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['invited_by_id'], ['users.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('household_id', 'user_id')
    )
    op.create_index(op.f('ix_invitations_household_id'), 'invitations', ['household_id'], unique=False)
    op.create_index(op.f('ix_invitations_user_id'), 'invitations', ['user_id'], unique=False)
    op.create_table('members',
    sa.Column('user_id', sa.String(), nullable=False),
    sa.Column('household_id', sa.String(), nullable=False),
    sa.Column('joined_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['household_id'], ['households.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id')
    )
    op.create_index(op.f('ix_members_household_id'), 'members', ['household_id'], unique=False)
    op.create_table('recipes',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('household_id', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('photo', sa.String(), nullable=True),
    sa.Column('source_url', sa.String(), nullable=True),
    sa.Column('duration_min', sa.Integer(), nullable=True),
    sa.Column('servings', sa.Integer(), nullable=False),
    sa.CheckConstraint('servings > 0', name='recipes_servings'),
    sa.ForeignKeyConstraint(['household_id'], ['households.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_recipes_household_id'), 'recipes', ['household_id'], unique=False)
    op.create_table('weeks',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('household_id', sa.String(), nullable=False),
    sa.Column('start', sa.Date(), nullable=False),
    sa.Column('validated', sa.Boolean(), nullable=False),
    sa.CheckConstraint('extract(isodow FROM start) = 1', name='weeks_monday'),
    sa.ForeignKeyConstraint(['household_id'], ['households.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('household_id', 'start')
    )
    op.create_index(op.f('ix_weeks_household_id'), 'weeks', ['household_id'], unique=False)
    op.create_table('away',
    sa.Column('user_id', sa.String(), nullable=False),
    sa.Column('weekday', sa.Integer(), nullable=False),
    sa.Column('slot', sa.String(), nullable=False),
    sa.CheckConstraint("slot IN ('midi', 'soir')", name='away_slot'),
    sa.CheckConstraint('weekday BETWEEN 1 AND 7', name='away_weekday'),
    sa.ForeignKeyConstraint(['user_id'], ['members.user_id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'weekday', 'slot')
    )
    op.create_table('dishes',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('week_id', sa.String(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('slot', sa.String(), nullable=False),
    sa.Column('recipe_id', sa.String(), nullable=False),
    sa.CheckConstraint("slot IN ('midi', 'soir')", name='dishes_slot'),
    sa.ForeignKeyConstraint(['recipe_id'], ['recipes.id'], ),
    sa.ForeignKeyConstraint(['week_id'], ['weeks.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('week_id', 'day', 'slot', 'recipe_id')
    )
    op.create_index(op.f('ix_dishes_recipe_id'), 'dishes', ['recipe_id'], unique=False)
    op.create_table('ingredients',
    sa.Column('recipe_id', sa.String(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('quantity', sa.Numeric(precision=10, scale=3), nullable=False),
    sa.Column('unit', sa.String(), nullable=False),
    sa.Column('aisle', sa.String(), nullable=True),
    sa.CheckConstraint("unit IN ('g', 'kg', 'ml', 'cl', 'l', 'piece')", name='ingredients_unit'),
    sa.CheckConstraint('quantity > 0', name='ingredients_quantity'),
    sa.ForeignKeyConstraint(['recipe_id'], ['recipes.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('recipe_id', 'position')
    )
    op.create_table('week_recipes',
    sa.Column('week_id', sa.String(), nullable=False),
    sa.Column('recipe_id', sa.String(), nullable=False),
    sa.ForeignKeyConstraint(['recipe_id'], ['recipes.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['week_id'], ['weeks.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('week_id', 'recipe_id')
    )
    op.create_table('eaters',
    sa.Column('dish_id', sa.String(), nullable=False),
    sa.Column('user_id', sa.String(), nullable=False),
    sa.ForeignKeyConstraint(['dish_id'], ['dishes.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['members.user_id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('dish_id', 'user_id')
    )
    op.create_index(op.f('ix_eaters_user_id'), 'eaters', ['user_id'], unique=False)
    op.alter_column('users', 'email',
               existing_type=sa.VARCHAR(),
               nullable=True)


def downgrade() -> None:
    op.alter_column('users', 'email',
               existing_type=sa.VARCHAR(),
               nullable=False)
    op.drop_index(op.f('ix_eaters_user_id'), table_name='eaters')
    op.drop_table('eaters')
    op.drop_table('week_recipes')
    op.drop_table('ingredients')
    op.drop_index(op.f('ix_dishes_recipe_id'), table_name='dishes')
    op.drop_table('dishes')
    op.drop_table('away')
    op.drop_index(op.f('ix_weeks_household_id'), table_name='weeks')
    op.drop_table('weeks')
    op.drop_index(op.f('ix_recipes_household_id'), table_name='recipes')
    op.drop_table('recipes')
    op.drop_index(op.f('ix_members_household_id'), table_name='members')
    op.drop_table('members')
    op.drop_index(op.f('ix_invitations_user_id'), table_name='invitations')
    op.drop_index(op.f('ix_invitations_household_id'), table_name='invitations')
    op.drop_table('invitations')
    op.drop_table('households')
