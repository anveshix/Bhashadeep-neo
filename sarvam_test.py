import os
import sys
from dotenv import load_dotenv

# Load environment variables from .env
load_dotenv()

api_key = os.getenv("SARVAM_API_KEY")
if not api_key:
    print("Error: SARVAM_API_KEY is not set in .env file.", file=sys.stderr)
    sys.exit(1)

from sarvamai import SarvamAI

client = SarvamAI(api_subscription_key=api_key)

response = client.chat.completions(
    model="sarvam-105b-conversations",
    messages=[
        {"role": "user", "content": "Hello! Give a brief introduction of yourself in 1-2 sentences."}
    ]
)

print(response.choices[0].message.content)
