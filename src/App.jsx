import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, collection, onSnapshot, doc, addDoc, query, orderBy, setLogLevel 
} from 'firebase/firestore';

// Configuration loaded from global Canvas environment variables
// NOTE: These variables are replaced by Vercel's build process when using environment variables starting with VITE_
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

// Set Firebase log level to Debug to monitor Firestore connection
setLogLevel('debug');

// --- Firebase Connection Logic and Hooks ---

function useFirebaseSetup() {
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [userId, setUserId] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    if (Object.keys(firebaseConfig).length === 0) {
      console.error("Firebase Config is not available. Check VITE_FIREBASE_CONFIG.");
      setAuthError("Firebase configuration not found. Please set VITE_FIREBASE_CONFIG.");
      return;
    }

    try {
      const app = initializeApp(firebaseConfig);
      const firestore = getFirestore(app);
      const authentication = getAuth(app);
      
      setDb(firestore);
      setAuth(authentication);

      // 1. Authentication
      const signIn = async () => {
        try {
          if (initialAuthToken) {
            await signInWithCustomToken(authentication, initialAuthToken);
            console.log("Signed in with custom token.");
          } else {
            // Sign in anonymously if no custom token is available (standard Vercel use case)
            await signInAnonymously(authentication);
            console.log("Signed in anonymously.");
          }
        } catch (error) {
          console.error("Error during Firebase authentication:", error);
          setAuthError(`Auth Error: ${error.message}`);
        }
      };

      signIn();

      // 2. Auth State Change Listener
      const unsubscribe = onAuthStateChanged(authentication, (user) => {
        if (user) {
          setUserId(user.uid);
          console.log("User ID set:", user.uid);
        } else {
          setUserId(null);
          console.log("User signed out or failed to authenticate.");
        }
        setIsReady(true);
      });

      return () => unsubscribe();
    } catch (e) {
      console.error("Firebase initialization error:", e);
      setAuthError(`Initialization Error: ${e.message}`);
    }
  }, []);

  return { db, auth, userId, isReady, authError };
}

// --- Admin Form Component ---

function AdminForm({ db, userId, isReady }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageURL, setImageURL] = useState('');
  const [category, setCategory] = useState(''); 
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!db || !isReady || !userId || !title || !content || !category.trim()) {
      setMessage('Please fill in the Title, Content, and Category (cannot be empty).');
      return;
    }

    setIsSubmitting(true);
    setMessage('');

    try {
      const newPost = {
        title,
        content,
        imageURL: imageURL || null,
        category: category.trim(), 
        timestamp: new Date().getTime(),
        authorId: userId,
        collectionPath: `/artifacts/${appId}/public/data/posts`
      };

      const postsCollectionRef = collection(db, `/artifacts/${appId}/public/data/posts`);
      await addDoc(postsCollectionRef, newPost);

      setMessage('Post successfully published!');
      setTitle('');
      setContent('');
      setImageURL('');
      setCategory(''); 
    } catch (error) {
      console.error('Error while adding document:', error);
      setMessage(`Failed to post: ${error.message}`);
    } finally {
      setIsSubmitting(false);
      setTimeout(() => setMessage(''), 5000);
    }
  };

  return (
    <div className="p-6 bg-white shadow-lg rounded-xl mb-8">
      <h2 className="text-2xl font-bold text-gray-800 mb-4 border-b pb-2">Create New Post</h2>
      <p className="text-sm text-gray-500 mb-4">Admin ID (for reference): <span className="font-mono text-xs p-1 bg-gray-100 rounded">{userId || 'Awaiting Auth...'}</span></p>

      {!isReady || !userId ? (
        <div className="text-center p-4 bg-yellow-100 text-yellow-800 rounded-lg">
          Awaiting Firebase authentication...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700">Category</label>
            <input
              type="text"
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-3 focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="Enter category (e.g., Technology, Business, Design)"
            />
          </div>

          <div>
            <label htmlFor="title" className="block text-sm font-medium text-gray-700">Post Title</label>
            <input
              type="text"
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-3 focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="Title (e.g., Building Apps with Arc)"
            />
          </div>

          <div>
            <label htmlFor="content" className="block text-sm font-medium text-gray-700">Content Body (Markdown Supported)</label>
            <textarea
              id="content"
              rows="6"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-3 focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="Write your article or thread here..."
            ></textarea>
          </div>

          <div>
            <label htmlFor="imageURL" className="block text-sm font-medium text-gray-700">Main Image URL (Optional)</label>
            <input
              type="url"
              id="imageURL"
              value={imageURL}
              onChange={(e) => setImageURL(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-3 focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="https://placehold.co/600x400"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !isReady || !userId}
            className={`w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white transition duration-150 ease-in-out ${
              isSubmitting ? 'bg-indigo-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500'
            }`}
          >
            {isSubmitting ? 'Publishing...' : 'Publish Post'}
          </button>
        </form>
      )}

      {message && (
        <div className="mt-4 p-3 text-sm bg-green-100 text-green-800 rounded-lg">
          {message}
        </div>
      )}
    </div>
  );
}

// --- Public View Component ---

function PublicArchive({ db, isReady, authError }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState('All');

  useEffect(() => {
    if (!db || !isReady) return;

    setLoading(true);
    setError(null);
    
    try {
      // Public Firestore Path
      const postsCollectionRef = collection(db, `/artifacts/${appId}/public/data/posts`);
      // Query ordered by latest time (descending)
      const q = query(postsCollectionRef, orderBy('timestamp', 'desc'));

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const postsData = [];
        snapshot.forEach((doc) => {
          postsData.push({ id: doc.id, ...doc.data() });
        });
        setPosts(postsData);
        setLoading(false);
      }, (err) => {
        console.error("Firestore OnSnapshot Error:", err);
        setError(`Failed to load posts: ${err.message}`);
        setLoading(false);
      });

      return () => unsubscribe(); // Cleanup listener
    } catch (e) {
      console.error("Firestore listener setup error:", e);
      setError("Data connection setup error.");
      setLoading(false);
    }

  }, [db, isReady]);

  // Categories are dynamically fetched from existing posts
  const allCategories = ['All', ...new Set(posts.map(p => p.category))];
  
  const filteredPosts = posts.filter(post => 
    activeCategory === 'All' || post.category === activeCategory
  );

  const formatTimestamp = (timestamp) => {
    if (!timestamp) return 'Date unknown';
    // Format date in English locale
    return new Date(timestamp).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };
  
  const truncateContent = (text, wordLimit) => {
    if (!text) return '';
    const words = text.split(/\s+/);
    if (words.length <= wordLimit) return text;
    return words.slice(0, wordLimit).join(' ') + '...';
  };
  
  // Simple Markdown rendering component (simulation)
  const SimpleMarkdown = ({ text }) => {
    if (!text) return null;
    return (
      <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
        {text.split('\n').map((line, index) => (
          <React.Fragment key={index}>
            {line}
            <br />
          </React.Fragment>
        ))}
      </p>
    );
  };


  return (
    <div className="w-full">
      <h2 className="text-3xl font-extrabold text-gray-900 mb-6 border-b-2 pb-2">Public Content Archive</h2>
      <p className="text-lg text-gray-500 mb-6">A curated collection of selected articles and threads.</p>

      {authError && (
        <div className="p-4 mb-4 bg-red-100 text-red-800 rounded-lg">
          {authError}
        </div>
      )}

      {/* Category Filter: Uses categories dynamically entered by the admin */}
      <div className="flex flex-wrap gap-2 mb-8">
        {allCategories.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-4 py-2 text-sm font-medium rounded-full transition duration-150 ${
              activeCategory === cat 
                ? 'bg-gray-900 text-white shadow-md'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>


      {loading && (
        <div className="text-center p-8 text-indigo-600">
          Loading posts...
        </div>
      )}
      
      {error && (
        <div className="p-4 bg-red-100 text-red-800 rounded-lg">
          {error}
        </div>
      )}

      {filteredPosts.length === 0 && !loading && (
        <div className="text-center p-8 text-gray-500 border border-dashed rounded-lg">
          No posts found in category "{activeCategory}".
        </div>
      )}

      {/* Post List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {filteredPosts.map((post) => (
          <div key={post.id} className="bg-white rounded-xl shadow-lg hover:shadow-xl transition duration-300 overflow-hidden border border-gray-100">
            {post.imageURL && (
              <img 
                src={post.imageURL} 
                alt={post.title} 
                className="w-full h-48 object-cover"
                onError={(e) => { e.target.onerror = null; e.target.src = "https://placehold.co/600x400/F3F4F6/9CA3AF?text=No+Image"; }}
              />
            )}
            <div className="p-5">
              <span className="inline-block px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-600 bg-indigo-100 rounded-full mb-2">
                {post.category}
              </span>
              <h3 className="text-xl font-bold text-gray-900 mb-2 line-clamp-2">
                {post.title}
              </h3>
              <div className="text-sm text-gray-500 mb-3">
                {formatTimestamp(post.timestamp)}
              </div>
              <SimpleMarkdown text={truncateContent(post.content, 30)} />
              
              <button className="mt-4 text-indigo-600 hover:text-indigo-800 font-medium text-sm">
                Read More (Simulation)
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Main Application Component ---

export default function App() {
  const { db, userId, isReady, authError } = useFirebaseSetup();
  const [isAdminView, setIsAdminView] = useState(true);
  
  const profileName = "0xmjfmjf";
  const xUrl = "https://x.com/0xmjfmjf";
  // Project Arc Links
  const xArcUrl = "https://x.com/arc";
  const discordUrl = "https://discord.gg/buildonarc";
  // Logo URL
  const appLogoUrl = "https://pbs.twimg.com/profile_images/1955238194443849732/sHyVRItm_400x400.jpg";

  return (
    <div className="min-h-screen bg-gray-50 font-sans p-4 sm:p-8">
      <header className="flex flex-col sm:flex-row justify-between items-center mb-10 pb-4 border-b">
        <div className="flex items-center space-x-3 mb-4 sm:mb-0">
          {/* App Logo */}
          <img src={appLogoUrl} alt="App Logo" className="h-10 w-10 rounded-full" />
          <h1 className="text-4xl font-black text-gray-900">
            <span className="text-indigo-600">Arc</span> Content
          </h1>
          {/* Link to personal X profile in the header */}
          <a href={xUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-800 text-sm font-medium transition duration-150">
            @{profileName}
          </a>
        </div>

        <button
          onClick={() => setIsAdminView(!isAdminView)}
          className="px-4 py-2 bg-indigo-500 text-white text-sm font-medium rounded-lg hover:bg-indigo-600 transition shadow-md"
        >
          {isAdminView ? 'View Public Archive' : 'Back to Admin'}
        </button>
      </header>

      <main className="max-w-6xl mx-auto">
        {isAdminView ? (
          <AdminForm db={db} userId={userId} isReady={isReady} />
        ) : (
          <PublicArchive db={db} isReady={isReady} authError={authError} />
        )}
      </main>
      
      {/* Footer with updated Branding links */}
      <footer className="mt-12 pt-6 border-t text-center text-sm text-gray-500">
        <p className="mb-2">
          Built by <span className="font-semibold text-gray-700">{profileName}</span> as a "Build on Arc" project.
        </p>
        <div className="flex justify-center space-x-4">
          {/* X Arc */}
          <a href={xArcUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-500 hover:text-indigo-700 transition">
            <span className="font-bold">X Arc</span>
          </a>
          <span className="text-gray-400">|</span>
          {/* Arc Discord */}
          <a href={discordUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-500 hover:text-indigo-700 transition">
            Arc Discord
          </a>
        </div>
      </footer>
    </div>
  );
}