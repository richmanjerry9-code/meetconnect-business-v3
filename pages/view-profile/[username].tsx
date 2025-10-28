// src/pages/view-profile/[username].tsx
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { db } from '@/lib/firebase';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import styles from '@/styles/Home.module.css';

// Inline types
interface Item {
  name: string;
  price: number;
  image?: string;
}

interface Service {
  name: string;
  price: number;
}

interface Profile {
  id: string;
  name: string;
  username: string;
  category?: string;
  shopPic?: string;
  bio?: string;
  area?: string;
  ward?: string;
  county?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  items?: Item[];
  services?: Service[];
}

// Dynamic import for Leaflet map to prevent SSR issues
const DynamicMap = dynamic(
  () => import('@/components/ProfileMap'),
  { ssr: false }
);

export default function ViewProfile() {
  const router = useRouter();
  const username = Array.isArray(router.query.username)
    ? router.query.username[0]
    : router.query.username;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInquiry, setShowInquiry] = useState(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [buyerAddress, setBuyerAddress] = useState('');
  const [deliveryPros, setDeliveryPros] = useState<Profile[]>([]);

  useEffect(() => {
    if (!username) return;

    const fetchData = async () => {
      try {
        const q = query(
          collection(db, 'profiles'),
          where('username', '==', username)
        );
        const snap = await getDocs(q);
        if (snap.empty) {
          setProfile(null);
          return;
        }
        const data = { id: snap.docs[0].id, ...snap.docs[0].data() } as Profile;
        setProfile(data);

        if (data.ward) {
          const delQ = query(
            collection(db, 'profiles'),
            where('category', '==', 'Delivery'),
            where('ward', '==', data.ward)
          );
          const delSnap = await getDocs(delQ);
          setDeliveryPros(
            delSnap.docs
              .slice(0, 3)
              .map((d) => ({ id: d.id, ...d.data() } as Profile))
          );
        }
      } catch (e) {
        console.error('Fetch error:', e);
        setProfile(null);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [username]);

  const toggleItem = (name: string) => {
    setSelectedItems((prev) =>
      prev.includes(name) ? prev.filter((i) => i !== name) : [...prev, name]
    );
  };

  const sendInquiry = async () => {
    if (selectedItems.length === 0) {
      alert('Please select at least one item');
      return;
    }

    try {
      await addDoc(collection(db, 'inquiries'), {
        toProfile: profile!.id,
        items: selectedItems,
        address: buyerAddress,
        deliveryPros,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      if (typeof window !== 'undefined') {
        const message = `Inquiry:\n${selectedItems.join(', ')}\nDeliver to: ${buyerAddress}`;
        window.open(
          `https://wa.me/${profile!.phone}?text=${encodeURIComponent(message)}`
        );
      }

      setShowInquiry(false);
      alert('Inquiry sent via WhatsApp!');
    } catch (error) {
      console.error('Inquiry failed:', error);
      alert('Failed to send inquiry');
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <p className={styles.noProfiles}>Loading profile...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className={styles.container}>
        <p className={styles.noProfiles}>Profile not found</p>
        <button onClick={() => router.push('/')} className={styles.inquireBtn}>
          Back to Feed
        </button>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <button onClick={() => router.push('/')} className={styles.inquireBtn}>
        Back to Feed
      </button>

      <div className={styles.profileCard}>
        {profile.shopPic ? (
          <Image
            src={profile.shopPic}
            alt={profile.name}
            width={220}
            height={220}
            className={styles.profileImage}
            style={{ borderRadius: 10 }}
          />
        ) : (
          <div className={styles.placeholderImage}>No Photo</div>
        )}

        <h1>{profile.name}</h1>
        <p>
          @{profile.username} • {profile.category || 'Business'}
        </p>
        <p className={styles.location}>
          {profile.area}, {profile.ward}, {profile.county}
        </p>

        {profile.bio && <p style={{ margin: '10px 0' }}>{profile.bio}</p>}

        {/* Items Gallery */}
        {profile.items && profile.items.length > 0 && (
          <div className={styles.gallerySection}>
            <h3 className={styles.sectionTitle}>Items</h3>
            <Swiper spaceBetween={10} slidesPerView={1} pagination={{ clickable: true }}>
              {profile.items.map((item: Item, i: number) => (
                <SwiperSlide key={i}>
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.name}
                      width={300}
                      height={200}
                      style={{ borderRadius: 8, width: '100%', height: 'auto' }}
                    />
                  ) : (
                    <div
                      style={{
                        height: 200,
                        background: '#e6f3e6',
                        borderRadius: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#228B22',
                      }}
                    >
                      No image
                    </div>
                  )}
                  <p style={{ textAlign: 'center', marginTop: 8 }}>
                    {item.name} – KSh {item.price}
                  </p>
                </SwiperSlide>
              ))}
            </Swiper>
          </div>
        )}

        {/* Services */}
        {profile.services && profile.services.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <h3 className={styles.sectionTitle}>Services</h3>
            <div className={styles.services}>
              {profile.services.map((service: Service, i: number) => (
                <span key={i} className={styles.serviceTag}>
                  {service.name} – KSh {service.price}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Map */}
        {profile.lat && profile.lng && (
          <div className={styles.mapEmbed} style={{ marginTop: 20 }}>
            <DynamicMap lat={profile.lat} lng={profile.lng} name={profile.name} />
          </div>
        )}

        {profile.phone && (
          <a
            href={`tel:${profile.phone}`}
            className={styles.phoneLink}
            style={{ display: 'block', margin: '15px 0' }}
          >
            Call {profile.phone}
          </a>
        )}

        <button
          onClick={() => setShowInquiry(true)}
          className={styles.inquireBtn}
          style={{ marginTop: 15 }}
        >
          Inquire Now
        </button>
      </div>

      {/* INQUIRY MODAL */}
      {showInquiry && (
        <div className={styles.modal}>
          <div className={`${styles.modalContent} ${styles.inquiryModal}`}>
            <button
              onClick={() => setShowInquiry(false)}
              className={styles.close}
              aria-label="Close"
            >
              ×
            </button>

            <h3>Inquire from {profile.name}</h3>

            {[...(profile.items || []), ...(profile.services || [])].map((it: Item | Service, i: number) => (
              <label key={i} className={styles.itemCheckbox}>
                <input
                  type="checkbox"
                  checked={selectedItems.includes(it.name)}
                  onChange={() => toggleItem(it.name)}
                />
                {it.name} – KSh {it.price}
              </label>
            ))}

            <input
              type="text"
              placeholder="Your delivery address"
              value={buyerAddress}
              onChange={(e) => setBuyerAddress(e.target.value)}
              className={styles.input}
            />

            {deliveryPros.length > 0 && (
              <div className={styles.deliveryMatch}>
                <h4>Delivery Pros Nearby</h4>
                {deliveryPros.map((p: Profile, i: number) => (
                  <div key={p.id} className={styles.deliveryPro}>
                    <span>{p.name}</span>
                    <button className={styles.inquireBtn}>Match</button>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.modalButtons}>
              <button onClick={sendInquiry} className={styles.inquireBtn}>
                Send via WhatsApp
              </button>
              <button
                onClick={() => setShowInquiry(false)}
                style={{
                  background: '#ccc',
                  color: '#000',
                  padding: '10px 20px',
                  border: 'none',
                  borderRadius: 5,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


