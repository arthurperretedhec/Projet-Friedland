"""Automatic NAF sources keep the G9 verification boundary intact."""

import csv

from app.data.naf_codes import load_site_nafs

COLS = [
    "company_website", "company_naf_code", "naf_source", "name_check", "holding_code",
    "company_siren", "verification_level", "website_identity_evidence_url",
]


def _write(path, rows):
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=COLS)
        writer.writeheader()
        for row in rows:
            writer.writerow(row)


def test_naf_auto_enrichment_verification_levels(tmp_path):
    folder = tmp_path / "naf_lookup"
    folder.mkdir()
    _write(folder / "part-1-of-1.csv", [{
        "company_website": "https://already.fr/", "company_naf_code": "62.01Z",
        "naf_source": "legal_notice", "name_check": "ok",
    }])
    _write(folder / "part-enrichment-1-of-2.csv", [
        {
            "company_website": "https://website.fr/", "company_naf_code": "32.50A",
            "naf_source": "website_registry_correlated", "verification_level": "website_correlated",
            "website_identity_evidence_url": "https://www.website.fr/mentions-legales",
        },
        {
            "company_website": "https://candidate.fr/", "company_naf_code": "46.51Z",
            "naf_source": "registry_name_exact", "verification_level": "name_only",
        },
        {
            "company_website": "https://bad-proof.fr/", "company_naf_code": "46.51Z",
            "naf_source": "website_registry_correlated", "verification_level": "website_correlated",
            "website_identity_evidence_url": "https://unrelated.fr/legal",
        },
        {
            "company_website": "https://holding.fr/", "company_naf_code": "64.20Z",
            "naf_source": "website_registry_correlated", "verification_level": "website_correlated",
            "website_identity_evidence_url": "https://holding.fr/mentions-legales",
        },
    ])
    result = load_site_nafs(tmp_path)
    assert result["https://already.fr/"] == ("62.01Z", True)
    assert result["https://website.fr/"] == ("32.50A", True)
    assert result["https://candidate.fr/"] == ("46.51Z", False)
    assert "https://bad-proof.fr/" not in result
    assert "https://holding.fr/" not in result


def test_legacy_verified_not_downgraded(tmp_path):
    folder = tmp_path / "naf_lookup"
    folder.mkdir()
    _write(folder / "part-1-of-1.csv", [{
        "company_website": "https://stable.fr/", "company_naf_code": "72.19Z",
        "naf_source": "legal_notice", "name_check": "ok",
    }])
    _write(folder / "part-enrichment-1-of-2.csv", [{
        "company_website": "https://stable.fr/", "company_naf_code": "62.01Z",
        "naf_source": "registry_name_exact", "verification_level": "name_only",
    }])
    assert load_site_nafs(tmp_path)["https://stable.fr/"] == ("72.19Z", True)
