"""Downloads a page or an image from an address typed by a user: only public servers, limited size and time."""

import socket
import time
from ipaddress import ip_address

import httpcore
import httpx

MAX_SECONDS = 12


class _PublicOnly(httpcore.SyncBackend):
    """Checks the very address it connects to, redirects included, so a name cannot change in between."""

    def connect_tcp(self, host, port, **options):
        if port not in (80, 443):
            raise httpcore.ConnectError(f"Port {port} refused")
        # shortcut: IPv4 only, to revisit if recipe sites drop it.
        try:
            found = socket.getaddrinfo(host, port, family=socket.AF_INET, type=socket.SOCK_STREAM)
        except (OSError, UnicodeError) as error:
            raise httpcore.ConnectError(str(error))
        address = found[0][4][0]
        ip = ip_address(address)
        if not ip.is_global or ip.is_multicast:
            raise httpcore.ConnectError(f"{host} is not a public address")
        return super().connect_tcp(address, port, **options)


class _Transport(httpx.HTTPTransport):
    def __init__(self) -> None:
        super().__init__()
        # httpx has no public way to choose the backend; test_importing.py checks that this one is used.
        self._pool = httpcore.ConnectionPool(ssl_context=httpx.create_ssl_context(), network_backend=_PublicOnly())


def download(url: str, max_bytes: int) -> tuple[bytes, str | None]:
    """The content and its declared charset. Raises httpx.HTTPError or httpx.InvalidURL."""
    deadline = time.monotonic() + MAX_SECONDS
    headers = {"User-Agent": "Foody/1.0", "Accept-Language": "fr,en;q=0.5"}
    # trust_env off: a proxy from the environment would skip the check above.
    with httpx.Client(
        transport=_Transport(), trust_env=False, follow_redirects=True, max_redirects=5, timeout=5, headers=headers
    ) as client:
        with client.stream("GET", url) as response:
            response.raise_for_status()
            content = bytearray()
            for chunk in response.iter_bytes():
                content += chunk
                if len(content) > max_bytes or time.monotonic() > deadline:
                    raise httpx.ReadError("Too big or too slow", request=response.request)
            return bytes(content), response.charset_encoding
