.PHONY: up down logs test check db-shell

up:
	docker compose up -d --build web db-backup

down:
	docker compose down

logs:
	docker compose logs -f web backend

# Isolated: test-db (tmpfs, foody_test), never the `db` service.
test:
	docker compose build backend-test
	docker compose run --rm backend-test; status=$$?; docker compose rm -sf test-db; exit $$status

check:
	cd front && npx tsc --noEmit && npm test

db-shell:
	docker compose exec db psql -U foody foody
