"""The dashboard fallback route must serve files from the static folder only."""
import os
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

import app.main as main

pytestmark = pytest.mark.skipif(not os.path.isdir(main._static_dir), reason="the static folder is not there")


@pytest.fixture
def static_site(tmp_path, monkeypatch):
    root = tmp_path / "static"
    root.mkdir()
    (root / "index.html").write_text("DASHBOARD")
    (root / "logo.txt").write_text("LOGO")
    (tmp_path / "secret.txt").write_text("SECRET")
    sibling = tmp_path / "static-old"   # shares the folder's name as a prefix
    sibling.mkdir()
    (sibling / "secret.txt").write_text("SECRET")
    monkeypatch.setattr(main, "_static_dir", str(root))
    return tmp_path


def test_files_outside_the_static_folder_are_not_served(static_site):
    client = TestClient(main.app)
    crafted = [
        "/" + quote("../secret.txt", safe="").replace(".", "%2e", 2),
        "/..%2fsecret.txt",
        "/x%2f..%2f..%2fsecret.txt",
        "/..%2fstatic-old%2fsecret.txt",
        "/" + quote(str(static_site / "secret.txt"), safe=""),   # absolute path
        "/" + str(static_site / "secret.txt"),
    ]
    for url in crafted:
        res = client.get("http://testserver" + url)
        assert "SECRET" not in res.text, url


def test_static_files_and_dashboard_screens_still_load(static_site):
    client = TestClient(main.app)
    assert client.get("/logo.txt").text == "LOGO"
    assert client.get("/admin/features").text == "DASHBOARD"
