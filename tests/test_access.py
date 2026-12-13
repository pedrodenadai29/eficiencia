"""Testes isolados da política de acesso E102, com dados exclusivamente fictícios."""
import hashlib
import os
import unittest
from unittest.mock import patch

import servidor


def sample():
    salt = b"synthetic-test!!"
    digest = hashlib.pbkdf2_hmac("sha256", b"demo-password", salt, 120000).hex()
    account = dict(user="demo", role="factory", factoryKey="DEMO-A", sectorKey="S1",
                   enabled=True, salt=salt.hex(), passwordHash=digest)
    return dict(
        catalog={"DEMO-A": {"products": {"S1": {}, "S2": {}}}, "DEMO-B": {"products": {"S1": {}}}},
        master=dict(users=[account, {"user": "gerencial", "role": "admin", "enabled": True},
                           {"user": "processos", "role": "processes", "enabled": True}],
                    factories=[{"code": "DEMO-A", "accessEnabled": True}, {"code": "DEMO-B"}],
                    employees=[{"factory": "DEMO-A"}, {"factory": "DEMO-B"}], sectors=[],
                    routings={}),
        loans=[], production={}, productionHistory=[], imported=[],
    )


class TestAccess(unittest.TestCase):
    def test_setor_autenticado_e_senha_invalida(self):
        data = sample()
        payload = dict(profile="factory", factory="DEMO-A", sector="S1", password="demo-password")
        self.assertIsNotNone(servidor.authenticate(data, payload))
        for change in ({"password": "wrong"}, {"sector": "S2"}, {"factory": "DEMO-B"}):
            self.assertIsNone(servidor.authenticate(data, {**payload, **change}))
        data["master"]["users"][0]["enabled"] = False
        self.assertIsNone(servidor.authenticate(data, payload))

    def test_sem_credencial_gerencial_implicita(self):
        data = sample()
        with patch.dict(os.environ, {}, clear=True):
            for role, user in (("admin", "gerencial"), ("processes", "processos")):
                self.assertIsNone(servidor.authenticate(data, dict(profile=role, user=user, password="demo-password")))
        with patch.dict(os.environ, {"EFICIENCIA_GERENCIAL_SENHA": "synthetic-secret"}, clear=True):
            self.assertIsNotNone(servidor.authenticate(data, dict(profile="admin", user="gerencial", password="synthetic-secret")))

    def test_restricao_de_edicao_por_fabrica_e_setor(self):
        session = dict(role="factory", factoryKey="DEMO-A", sectorKey="S1")
        servidor.check_sector(session, "DEMO-A", "S1")
        for factory, sector in (("DEMO-A", "S2"), ("DEMO-B", "S1")):
            with self.assertRaises(PermissionError):
                servidor.check_sector(session, factory, sector)

    def test_filtragem_remove_outras_fabricas_e_credenciais(self):
        data = sample()
        out = servidor.filtered(data, dict(role="factory", factoryKey="DEMO-A", sectorKey="S1"))
        self.assertEqual(set(out["catalog"]), {"DEMO-A"})
        self.assertEqual(out["master"]["employees"], [{"factory": "DEMO-A"}])
        self.assertNotIn("users", out["master"])
        self.assertIn("users", data["master"])


if __name__ == "__main__":
    unittest.main()
