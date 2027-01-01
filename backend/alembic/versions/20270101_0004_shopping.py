"""shopping list"""

import sqlalchemy as sa
from alembic import op

revision = '20270101_0004'
down_revision = '20261231_0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('taken',
    sa.Column('week_id', sa.String(), nullable=False),
    sa.Column('key', sa.String(), nullable=False),
    sa.Column('amount', sa.BigInteger(), nullable=False),
    sa.ForeignKeyConstraint(['week_id'], ['weeks.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('week_id', 'key')
    )
    op.create_table('extras',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('week_id', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('ticked', sa.Boolean(), nullable=False),
    sa.ForeignKeyConstraint(['week_id'], ['weeks.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_extras_week_id'), 'extras', ['week_id'], unique=False)
    op.create_table('aisle_choices',
    sa.Column('household_id', sa.String(), nullable=False),
    sa.Column('name_key', sa.String(), nullable=False),
    sa.Column('aisle', sa.String(), nullable=False),
    sa.ForeignKeyConstraint(['household_id'], ['households.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('household_id', 'name_key')
    )
    # Never written: replaced by aisle_choices.
    op.drop_column('ingredients', 'aisle')


def downgrade() -> None:
    op.add_column('ingredients', sa.Column('aisle', sa.String(), nullable=True))
    op.drop_table('aisle_choices')
    op.drop_index(op.f('ix_extras_week_id'), table_name='extras')
    op.drop_table('extras')
    op.drop_table('taken')
