import { useEffect, useState } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

const initialProduct = {
  name: '',
  description: '',
  price: '',
  currency: 'USD'
};

const initialConnection = {
  phone_number_id: '',
  access_token: ''
};

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const [products, setProducts] = useState([]);
  const [connections, setConnections] = useState([]);
  const [productForm, setProductForm] = useState(initialProduct);
  const [connectionForm, setConnectionForm] = useState(initialConnection);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(true);

  const loadProducts = async () => {
    setLoadingProducts(true);
    try {
      const response = await api.get('/products');
      setProducts(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to load products');
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadConnections = async () => {
    try {
      const response = await api.get('/whatsapp/connections');
      setConnections(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to load WhatsApp connections');
    }
  };

  useEffect(() => {
    loadProducts();
    loadConnections();
  }, []);

  const submitProduct = async (event) => {
    event.preventDefault();
    setError('');
    setFeedback('');

    try {
      const response = await api.post('/products', {
        ...productForm,
        price: Number(productForm.price)
      });
      setProducts((previous) => [response.data, ...previous]);
      setProductForm(initialProduct);
      setFeedback('Product added successfully.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not add product');
    }
  };

  const submitConnection = async (event) => {
    event.preventDefault();
    setError('');
    setFeedback('');

    try {
      await api.post('/whatsapp/connections', connectionForm);
      setConnectionForm(initialConnection);
      setFeedback('WhatsApp connection saved. Bot is ready for incoming messages.');
      loadConnections();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save WhatsApp connection');
    }
  };

  const removeProduct = async (productId) => {
    setError('');
    setFeedback('');

    try {
      await api.delete(`/products/${productId}`);
      setProducts((previous) => previous.filter((product) => product.id !== productId));
      setFeedback('Product removed.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not remove product');
    }
  };

  return (
    <main className="dashboard-shell">
      <header className="topbar card">
        <div>
          <h1>Seller Dashboard</h1>
          <p>
            Signed in as <strong>{user?.name}</strong> ({user?.email})
          </p>
        </div>
        <button onClick={logout}>Logout</button>
      </header>

      {(feedback || error) && (
        <section className="card">
          {feedback && <p className="success">{feedback}</p>}
          {error && <p className="error">{error}</p>}
        </section>
      )}

      <section className="grid">
        <article className="card">
          <h2>Add Product</h2>
          <form className="stack" onSubmit={submitProduct}>
            <input
              required
              placeholder="Name"
              value={productForm.name}
              onChange={(event) => setProductForm({ ...productForm, name: event.target.value })}
            />
            <textarea
              required
              placeholder="Description"
              value={productForm.description}
              onChange={(event) => setProductForm({ ...productForm, description: event.target.value })}
            />
            <input
              required
              type="number"
              min="0"
              step="0.01"
              placeholder="Price"
              value={productForm.price}
              onChange={(event) => setProductForm({ ...productForm, price: event.target.value })}
            />
            <input
              required
              placeholder="Currency (e.g. USD)"
              value={productForm.currency}
              onChange={(event) => setProductForm({ ...productForm, currency: event.target.value })}
            />
            <button type="submit">Save Product</button>
          </form>
        </article>

        <article className="card">
          <h2>Connect WhatsApp</h2>
          <form className="stack" onSubmit={submitConnection}>
            <input
              required
              placeholder="Phone Number ID"
              value={connectionForm.phone_number_id}
              onChange={(event) =>
                setConnectionForm({ ...connectionForm, phone_number_id: event.target.value })
              }
            />
            <textarea
              required
              placeholder="Long-lived Access Token"
              value={connectionForm.access_token}
              onChange={(event) =>
                setConnectionForm({ ...connectionForm, access_token: event.target.value })
              }
            />
            <button type="submit">Save Connection</button>
          </form>

          <h3>Existing Connections</h3>
          {connections.length === 0 && <p>No connections yet.</p>}
          {connections.map((connection) => (
            <div key={connection.id} className="list-item">
              <p>
                <strong>Phone Number ID:</strong> {connection.phone_number_id}
              </p>
              <p>
                <strong>Access Token:</strong> {connection.access_token}
              </p>
            </div>
          ))}
        </article>
      </section>

      <section className="card">
        <h2>Your Products</h2>
        {loadingProducts && <p>Loading products...</p>}
        {!loadingProducts && products.length === 0 && <p>No products yet. Add your first product.</p>}

        {products.map((product) => (
          <div key={product.id} className="list-item">
            <p>
              <strong>{product.name}</strong>
            </p>
            <p>{product.description}</p>
            <p>
              {product.price} {product.currency}
            </p>
            <button onClick={() => removeProduct(product.id)}>Delete</button>
          </div>
        ))}
      </section>
    </main>
  );
}
