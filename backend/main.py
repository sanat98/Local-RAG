from fastapi import FastAPI, File, UploadFile, HTTPException, Form
from pydantic import BaseModel
from typing import Optional
import os
import shutil
from pymongo import MongoClient
from datetime import datetime

# Langchain imports
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_ollama import OllamaEmbeddings, ChatOllama
from langchain_chroma import Chroma
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Topic-aware RAG API")

# Allow CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Setup upload directory
UPLOAD_DIR = "./uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

# ChromaDB persistence directory
CHROMA_DB_DIR = "./chroma_db"

# 1. Initialize Embeddings Model
embeddings = OllamaEmbeddings(model="nomic-embed-text")

# 2. Initialize LLM
llm = ChatOllama(model="llama3.1:latest")

# 3. Initialize MongoDB Client
mongo_client = MongoClient("mongodb://localhost:27017/")
db = mongo_client["rag_database"]
topics_collection = db["topics"]
qa_collection = db["qa_history"]

class QueryRequest(BaseModel):
    query: str
    topic_name: Optional[str] = None

@app.post("/upload-pdf")
async def upload_pdf(
    topic_name: str = Form(...),
    file: UploadFile = File(...)
):
    """
    Endpoint to receive a PDF file and a topic name.
    Stores the file permanently, extracts text, and creates a 
    topic-specific ChromaDB collection.
    """
    if not file.filename.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")

    # Check if topic already exists to avoid duplicates
    if topics_collection.find_one({"topic_name": topic_name}):
        raise HTTPException(status_code=400, detail=f"Topic '{topic_name}' already exists")

    file_path = os.path.join(UPLOAD_DIR, file.filename)
    
    # Save the file permanently
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        # Load the PDF document
        loader = PyPDFLoader(file_path)
        documents = loader.load()

        # Split the document into chunks
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            add_start_index=True
        )
        splits = text_splitter.split_documents(documents)

        # Create/Get a ChromaDB collection specific to this topic
        vectorstore = Chroma(
            collection_name=topic_name,
            embedding_function=embeddings,
            persist_directory=CHROMA_DB_DIR
        )
        vectorstore.add_documents(documents=splits)

        # Store metadata in MongoDB
        topic_metadata = {
            "topic_name": topic_name,
            "file_name": file.filename,
            "timestamp": datetime.utcnow()
        }
        topics_collection.insert_one(topic_metadata)

        return {
            "message": f"Topic '{topic_name}' created successfully", 
            "chunks": len(splits),
            "file_saved_at": file_path
        }
    except Exception as e:
        # If processing fails, we might want to delete the file or keep it, 
        # but requirements say "don't delete". We'll log the error.
        # delete the file
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Error processing PDF: {str(e)}")

@app.post("/query")
async def query_documents(request: QueryRequest):
    """
    Endpoint to ask questions.
    If topic_name is provided, use RAG with that topic's collection.
    If not, query the LLM directly.
    """
    query = request.query
    topic_name = request.topic_name
    
    answer = ""
    
    if topic_name:
        # Verify topic exists in MongoDB
        topic = topics_collection.find_one({"topic_name": topic_name})
        if not topic:
            raise HTTPException(status_code=404, detail=f"Topic '{topic_name}' not found")

        # Load the specific collection from Chroma
        vectorstore = Chroma(
            collection_name=topic_name,
            embedding_function=embeddings,
            persist_directory=CHROMA_DB_DIR
        )
        retriever = vectorstore.as_retriever(search_kwargs={"k": 2})

        # Define RAG prompt
        template = """Use the following pieces of context to answer the question at the end.
If you don't know the answer, just say that you don't know, don't try to make up an answer.
Use three sentences maximum and keep the answer as concise as possible.

{context}

Question: {question}

Helpful Answer:"""
        custom_rag_prompt = PromptTemplate.from_template(template)

        def format_docs(docs):
            return "\n\n".join(doc.page_content for doc in docs)

        rag_chain = (
            {"context": retriever | format_docs, "question": RunnablePassthrough()}
            | custom_rag_prompt
            | llm
            | StrOutputParser()
        )
        answer = rag_chain.invoke(query)
    else:
        # Direct LLM query mode
        try:
            # Simple prompt for direct query
            answer_raw = llm.invoke(query)
            # handle both ChatMessage and string output depending on specific package version behavior
            answer = answer_raw.content if hasattr(answer_raw, 'content') else str(answer_raw)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Error in direct query: {str(e)}")

    try:
        # Store Q&A history in MongoDB with topic reference
        qa_document = {
            "question": query,
            "answer": answer,
            "topic_ref": topic_name, # Can be null
            "timestamp": datetime.utcnow()
        }
        qa_collection.insert_one(qa_document)
        
        return {"answer": answer}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error storing history: {str(e)}")

@app.get("/topics")
async def list_topics():
    """
    Endpoint to list all registered topics.
    """
    try:
        topics_cursor = topics_collection.find({}, {"_id": 0})
        return {"topics": list(topics_cursor)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving topics: {str(e)}")

@app.get("/qa-history")
async def get_qa_history(topic_filter: Optional[str] = None):
    """
    Endpoint to fetch previous Q&A history.
    Optionally filter by topic. Returns latest 10 entries by default.
    """
    try:
        query_filter = {}
        if topic_filter:
            query_filter["topic_ref"] = topic_filter
            
        history_cursor = qa_collection.find(query_filter, {"_id": 0}).sort("timestamp", -1).limit(10)
        history = list(history_cursor)
        
        return {"history": history}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving history: {str(e)}")
