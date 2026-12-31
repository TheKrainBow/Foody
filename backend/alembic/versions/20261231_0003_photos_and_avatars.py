"""photos and avatars"""

import sqlalchemy as sa
from alembic import op

revision = '20261231_0003'
down_revision = '20261231_0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('photos',
    sa.Column('id', sa.String(), nullable=False),
    sa.Column('recipe_id', sa.String(), nullable=False),
    sa.Column('jpeg', sa.LargeBinary(), nullable=False),
    sa.ForeignKeyConstraint(['recipe_id'], ['recipes.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('recipe_id')
    )
    op.drop_column('recipes', 'photo')
    op.add_column('users', sa.Column('avatar_url', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'avatar_url')
    op.add_column('recipes', sa.Column('photo', sa.VARCHAR(), autoincrement=False, nullable=True))
    op.drop_table('photos')
