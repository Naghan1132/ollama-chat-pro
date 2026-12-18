# NOVA — interface web locale pour Ollama

Une interface de chat personnalisée, servie par **FastAPI**, avec un frontend natif **HTML / CSS / JavaScript**. Les réponses sont diffusées en streaming depuis Ollama. Aucun framework frontend ni service cloud n'est nécessaire.

## Fonctionnalités

- Interface sombre responsive, indépendante de Streamlit.
- Détection des modèles installés dans Ollama.
- Streaming des réponses en temps réel (Server-Sent Events).
- Réglage du modèle, de la température et de la consigne système.
- Arrêt d'une génération et nouvelle conversation.
- Historique conservé en mémoire dans l'onglet du navigateur pendant la session.
- Vérification périodique de la disponibilité d'Ollama.

## Architecture

```text
ollama-chat-pro/
├── app/
│   ├── api/
│   │   └── routes.py          # Endpoints REST et streaming SSE
│   ├── services/
│   │   └── ollama_service.py  # Accès au client Ollama
│   ├── static/
│   │   ├── css/style.css      # Design responsive
│   │   ├── js/app.js          # État du chat et appels API
│   │   └── index.html
│   ├── config.py              # Configuration par variables d'environnement
│   ├── schemas.py             # Validation Pydantic
│   └── main.py                # Application FastAPI
├── tests/
├── .env.example
├── .gitignore
├── requirements.txt
└── README.md
```

## Prérequis

- Python 3.10 ou supérieur.
- Ollama installé et démarré.
- Au moins un modèle téléchargé (exemple : `ollama pull llama3.2:3b`).

## Installation

Depuis le dossier du projet :

### Linux / macOS

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

### Windows PowerShell

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

## Démarrage

Vérifie d'abord qu'Ollama répond :

```bash
ollama list
```

Puis démarre l'application :

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Ouvre ensuite <http://127.0.0.1:8000>.

L'API est documentée automatiquement sur <http://127.0.0.1:8000/docs>.

Pour accéder à l'interface depuis une autre machine de ton réseau, tu peux remplacer `127.0.0.1` par `0.0.0.0`, puis ouvrir le port 8000 dans ton pare-feu. Dans ce cas, protège l'accès (authentification, TLS et filtrage réseau) avant toute exposition : cette version est conçue pour un usage local de confiance.

## Configuration

Les variables d'environnement sont chargées depuis `.env` :

| Variable | Défaut | Description |
|---|---|---|
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Adresse du serveur Ollama |
| `MAX_HISTORY_MESSAGES` | `100` | Nombre maximal de messages transmis au modèle |

Tu peux également modifier la consigne système et la température directement dans le panneau Paramètres de l'interface.

## Notes techniques

- Le backend valide les rôles, la taille des messages et la température avant d'appeler Ollama.
- Le navigateur utilise `fetch()` et lit le flux SSE pour permettre l'arrêt de la génération.
- Le rendu Markdown côté navigateur échappe le HTML brut avant d'appliquer un formatage limité. Ce n'est pas un moteur Markdown complet.
- L'historique n'est pas persisté sur disque : recharger la page démarre une nouvelle conversation.
- Pour un déploiement partagé, ajouter authentification, limites de débit, journalisation structurée et tests d'intégration.
