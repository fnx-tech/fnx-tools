declare module '@m-lab/ndt7' {
  /** What the test page reads of a client or server measurement; each part is missing when the server did not send it. */
  export interface Ndt7ClientData {
    ElapsedTime?: number;
    MeanClientMbps?: number;
  }

  export interface Ndt7ServerData {
    TCPInfo?: { MinRTT?: number; BytesSent?: number; BytesRetrans?: number; BytesReceived?: number; ElapsedTime?: number };
    BBRInfo?: { MinRTT?: number };
  }

  export interface Ndt7Callbacks {
    error: (message: unknown) => void;
    downloadStart?: (data: unknown) => void;
    downloadMeasurement?: (event: { Source: string; Data: Ndt7ClientData & Ndt7ServerData }) => void;
    downloadComplete?: (event: { LastClientMeasurement?: Ndt7ClientData; LastServerMeasurement?: Ndt7ServerData }) => void;
    uploadStart?: (data: unknown) => void;
    uploadMeasurement?: (event: { Source: string; Data: Ndt7ClientData & Ndt7ServerData }) => void;
    uploadComplete?: (event: { LastClientMeasurement?: Ndt7ClientData; LastServerMeasurement?: Ndt7ServerData }) => void;
  }

  export interface Ndt7Config {
    userAcceptedDataPolicy: boolean;
    downloadworkerfile: string;
    uploadworkerfile: string;
  }

  export interface Ndt7Urls {
    '///ndt/v7/download': string;
    '///ndt/v7/upload': string;
  }

  export interface Ndt7 {
    /** Resolves to 0 on success, non-zero on failure. */
    downloadTest: (config: Ndt7Config, callbacks: Ndt7Callbacks, urls: Promise<Ndt7Urls>) => Promise<number | undefined>;
    uploadTest: (config: Ndt7Config, callbacks: Ndt7Callbacks, urls: Promise<Ndt7Urls>) => Promise<number | undefined>;
  }

  const ndt7: Ndt7;
  export default ndt7;
}
