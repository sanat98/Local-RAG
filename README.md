# Topic-Aware RAG Backend

A Retrieval-Augmented Generation (RAG) backend built with FastAPI, LangChain, ChromaDB, and MongoDB. It uses local models via Ollama for privacy and offline capability.

## Features
- **Topic-Based Isolation**: Separate vector stores for different topics.
- **Dynamic Querying**: Automatically switches between RAG (with topic) and direct LLM (without topic).
- **Persistent Storage**: Uploaded PDFs are kept in the `./uploads` directory.
- **Q&A History**: Session logs stored in MongoDB with topic references and timestamps.
- **CORS Enabled**: Ready for frontend integration.

## Prerequisites

1. **Ollama**: [Download and install Ollama](https://ollama.com/).
   - Pull the required models:
     ```bash
     ollama pull llama3.1:latest
     ollama pull nomic-embed-text
     ```
2. **MongoDB**: Ensure MongoDB is running locally on port `27017`.
3. **Python**: Version 3.10+ recommended.

## Setup

1. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

2. **Directory Structure**:
   The app will automatically create `./uploads` and `./chroma_db` folders on first run.

## Running the Application

Start the FastAPI server:
```bash
uvicorn main:app --reload
```
The server will be available at `http://127.0.0.1:8000`.

## API Documentation

- **Interactive Docs**: `http://127.0.0.1:8000/docs`

### Endpoints

1. **POST `/upload-pdf`**
   - Uploads a PDF to a specific topic.
   - Params: `topic_name` (Form field), `file` (PDF file).
   
2. **POST `/query`**
   - Query either a specific topic or the LLM generally.
   - Body: `{"query": "string", "topic_name": "string"}` (topic_name is optional).

3. **GET `/topics`**
   - Lists all registered topics and their associated files.

4. **GET `/qa-history`**
   - Retrieves the last 10 Q&A pairs.
   - Query Param: `topic_filter` (Optional).

## Example Commands

### Upload a PDF
```bash
curl -X POST "http://127.0.0.1:8000/upload-pdf" \
     -F "topic_name=AI_Research" \
     -F "file=@your_paper.pdf"
```

### Query with Topic (RAG)
```bash
curl -X POST "http://127.0.0.1:8000/query" \
     -H "Content-Type: application/json" \
     -d '{"query": "What are the main findings?", "topic_name": "AI_Research"}'
```

### List Topics
```bash
curl -X GET "http://127.0.0.1:8000/topics"
```
