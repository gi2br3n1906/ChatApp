import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Button,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Modal
} from "react-native";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { launchImageLibrary } from 'react-native-image-picker';
import {
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  messagesCollection,
  auth,
  signOut,
  // KITA PAKAI LAGI FITUR STORAGE
  storage,
  ref,
  uploadString, // <-- Kita pakai ini, paling stabil buat Android
  getDownloadURL
} from "../firebase";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../App";


type MessageType = {
  id: string;
  text: string;
  imageUrl?: string;
  user: string;
  createdAt: { seconds: number; nanoseconds: number } | null;
};

type Props = NativeStackScreenProps<RootStackParamList, "Chat">;

export default function ChatScreen({ route }: Props) {
  const userName = route.params.name;
  const [message, setMessage] = useState<string>("");
  const [messages, setMessages] = useState<MessageType[]>([]);

  // selectedImage menyimpan Base64 MURNI (tanpa 'data:image...')
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [fullImage, setFullImage] = useState<string | null>(null);

  const STORAGE_KEY = 'chat_history_v1';

  useEffect(() => {
    const loadLocalChat = async () => {
      try {
        const jsonValue = await AsyncStorage.getItem(STORAGE_KEY);
        if (jsonValue != null) setMessages(JSON.parse(jsonValue));
      } catch (e) {}
    };
    loadLocalChat();

    const q = query(messagesCollection, orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: MessageType[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...(doc.data() as Omit<MessageType, "id">) });
      });
      setMessages(list);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }, (error) => console.error(error));

    return () => unsub();
  }, []);


  // --- 1. PICK IMAGE (DENGAN KOMPRESI) ---
 const pickImage = async () => {
   const result = await launchImageLibrary({
     mediaType: 'photo',
     quality: 0.5,
     maxWidth: 600,
     maxHeight: 600,
     includeBase64: false // UBAH JADI FALSE
   });

   if (result.assets && result.assets.length > 0) {
     setSelectedImage(result.assets[0].uri || null); // Simpan URI, bukan base64
   }
 };

  // --- 2. SEND MESSAGE (UPLOAD KE STORAGE) ---
  const sendMessage = async () => {
    if (!message.trim() && !selectedImage) return;

    setIsUploading(true);

    try {
      let downloadUrl = null;

      if (selectedImage) {
        // Pakai Native SDK Storage
        const filename = `chat_images/${Date.now()}.jpg`;
        const reference = storage().ref(filename);

        // Upload file langsung dari URI
        await reference.putFile(selectedImage);

        // Dapatkan download URL
        downloadUrl = await reference.getDownloadURL();
      }

      await addDoc(messagesCollection, {
        text: message,
        imageUrl: downloadUrl,
        user: userName,
        createdAt: serverTimestamp(),
      });

      setMessage("");
      setSelectedImage(null);

    } catch (error: any) {
      console.error("Gagal kirim:", error);
      Alert.alert("Gagal Upload", error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleLogout = async () => {
    try { await signOut(auth); AsyncStorage.removeItem(STORAGE_KEY); } catch(e){}
  };

  const renderItem = ({ item }: { item: MessageType }) => (
    <View style={[styles.msgBox, item.user === userName ? styles.myMsg : styles.otherMsg]}>
      <Text style={styles.sender}>{item.user}</Text>

      {item.imageUrl && (
          <TouchableOpacity onPress={() => setFullImage(item.imageUrl!)}>
            <Image
                source={{ uri: item.imageUrl }}
                style={{ width: 200, height: 200, borderRadius: 8, marginBottom: 5, backgroundColor: '#ddd' }}
                resizeMode="cover"
            />
          </TouchableOpacity>
      )}

      {item.text ? <Text style={{ color: '#000' }}>{item.text}</Text> : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Text style={styles.headerText}>User: {userName}</Text>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 10 }}
        inverted
      />

      {/* Preview sebelum kirim */}
      {selectedImage && (
        <View style={styles.previewContainer}>
          {/* Langsung pakai URI tanpa data:image */}
          <Image source={{ uri: selectedImage }} style={styles.previewImage} />
          <TouchableOpacity onPress={() => setSelectedImage(null)} style={styles.closeButton}>
            <Text style={{color: 'white', fontWeight:'bold'}}>X</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.inputRow}>
        <TouchableOpacity onPress={pickImage} style={styles.imageButton} disabled={isUploading}>
            <Text style={{fontSize: 20}}>📷</Text>
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Ketik pesan..."
          placeholderTextColor="#666"
          value={message}
          onChangeText={setMessage}
          editable={!isUploading}
        />

        {isUploading ? (
            <ActivityIndicator size="small" color="#0000ff" />
        ) : (
            <Button title="Kirim" onPress={sendMessage} disabled={isUploading} />
        )}
      </View>

      <Modal visible={fullImage !== null} transparent={true} onRequestClose={() => setFullImage(null)}>
        <View style={styles.modalBackground}>
            <TouchableOpacity style={styles.modalClose} onPress={() => setFullImage(null)}>
                <Text style={{color: 'white', fontSize: 20}}>Tutup</Text>
            </TouchableOpacity>
            {fullImage && (
                <Image source={{ uri: fullImage }} style={styles.modalImage} resizeMode="contain" />
            )}
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  msgBox: { padding: 10, marginVertical: 6, borderRadius: 6, maxWidth: "80%" },
  myMsg: { backgroundColor: "#d1f0ff", alignSelf: "flex-end" },
  otherMsg: { backgroundColor: "#eee", alignSelf: "flex-start" },
  sender: { fontWeight: "bold", marginBottom: 2, fontSize: 12, color: '#444' },
  inputRow: { flexDirection: "row", padding: 10, borderTopWidth: 1, borderColor: "#ccc", alignItems: 'center', backgroundColor: '#fff' },
  input: { flex: 1, borderWidth: 1, marginRight: 10, padding: 8, borderRadius: 6, color: '#000', backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderBottomWidth: 1, borderColor: '#ccc', backgroundColor: '#f0f0f0' },
  headerText: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  logoutButton: { padding: 8, backgroundColor: '#ff4d4d', borderRadius: 5 },
  logoutButtonText: { color: '#fff', fontWeight: 'bold' },
  imageButton: { marginRight: 10, padding: 10, backgroundColor: '#eee', borderRadius: 20 },
  previewContainer: { padding: 10, borderTopWidth: 1, borderColor: '#ccc', flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9f9f9' },
  previewImage: { width: 80, height: 80, borderRadius: 8 },
  closeButton: { position: 'absolute', top: 5, left: 85, backgroundColor: 'red', borderRadius: 15, width: 25, height: 25, alignItems: 'center', justifyContent: 'center' },
  modalBackground: { flex: 1, backgroundColor: 'black', justifyContent: 'center', alignItems: 'center' },
  modalImage: { width: '100%', height: '80%' },
  modalClose: { position: 'absolute', top: 40, right: 20, zIndex: 1, padding: 10 }
});