"""Agrupación de piezas por hablante a partir de sus huellas de voz."""

import numpy as np

from ..config import SPEAKER_THRESHOLD

TINY_CLUSTER_SEC = 4.0  # grupos con menos voz total se reasignan al grupo más parecido
SMOOTH_MAX_SEC = 1.0  # piezas cortas "sándwich" entre dos del mismo hablante toman su etiqueta
SMOOTH_MAX_GAP = 1.0


class SpeakerDiarizer:
    """Acumula piezas (inicio, fin, huella) y devuelve una etiqueta de hablante por pieza.

    labels() re-agrupa todo cada vez, así las etiquetas de partes anteriores pueden corregirse
    con la información nueva.
    """

    def __init__(self, num_speakers=None):
        self.num_speakers = num_speakers
        self.starts = []
        self.ends = []
        self.embs = []

    def add(self, start, end, embedding):
        self.starts.append(float(start))
        self.ends.append(float(end))
        self.embs.append(embedding)

    def labels(self):
        n = len(self.embs)
        if n == 0:
            return []
        starts = np.asarray(self.starts)
        ends = np.asarray(self.ends)
        durs = ends - starts
        emb_idx = [i for i, e in enumerate(self.embs) if e is not None]
        if len(emb_idx) <= 1:
            return [0] * n

        labels = self._cluster(emb_idx, durs)
        labels = self._fill_missing(labels, emb_idx, starts, ends)
        labels = self._smooth(labels, starts, ends, durs)
        return self._renumber(labels, starts)

    def _cluster(self, emb_idx, durs):
        """Clustering jerárquico (enlace promedio, distancia coseno): N grupos fijos o por umbral."""
        from scipy.cluster.hierarchy import fcluster, linkage

        X = np.stack([self.embs[i] for i in emb_idx]).astype(np.float64)
        Z = linkage(X, method="average", metric="cosine")
        if self.num_speakers:
            raw = fcluster(Z, t=self.num_speakers, criterion="maxclust")
        else:
            raw = fcluster(Z, t=SPEAKER_THRESHOLD, criterion="distance")

        # Grupos diminutos (< 4 s de voz) -> grupo no diminuto más cercano (coseno al centroide)
        _, inv = np.unique(raw, return_inverse=True)
        total = np.bincount(inv, weights=durs[emb_idx])
        centroids = np.zeros((len(total), X.shape[1]))
        np.add.at(centroids, inv, X)
        centroids /= np.linalg.norm(centroids, axis=1, keepdims=True) + 1e-12
        big = np.flatnonzero(total >= TINY_CLUSTER_SEC)
        tiny = np.flatnonzero(total < TINY_CLUSTER_SEC)
        if len(big) and len(tiny):
            target = np.arange(len(total))
            target[tiny] = big[np.argmax(centroids[tiny] @ centroids[big].T, axis=1)]
            inv = target[inv]

        labels = [None] * len(self.embs)
        for i, lab in zip(emb_idx, inv, strict=False):
            labels[i] = int(lab)
        return labels

    @staticmethod
    def _fill_missing(labels, emb_idx, starts, ends):
        """Piezas sin huella: etiqueta de la pieza con huella más cercana en el tiempo."""
        mids = (starts + ends) / 2
        emb_mids = mids[emb_idx]
        order = np.argsort(emb_mids, kind="stable")
        sorted_mids = emb_mids[order]
        for i, lab in enumerate(labels):
            if lab is not None:
                continue
            pos = int(np.searchsorted(sorted_mids, mids[i]))
            cands = [p for p in (pos - 1, pos) if 0 <= p < len(sorted_mids)]
            best = min(cands, key=lambda p: abs(sorted_mids[p] - mids[i]))
            labels[i] = labels[emb_idx[order[best]]]
        return labels

    @staticmethod
    def _smooth(labels, starts, ends, durs):
        """Una pieza corta entre dos del mismo hablante, sin pausas largas, pasa a ese hablante."""
        out = list(labels)
        for i in range(1, len(labels) - 1):
            prev_lab, next_lab = labels[i - 1], labels[i + 1]
            if (
                durs[i] < SMOOTH_MAX_SEC
                and prev_lab == next_lab != labels[i]
                and starts[i] - ends[i - 1] < SMOOTH_MAX_GAP
                and starts[i + 1] - ends[i] < SMOOTH_MAX_GAP
            ):
                out[i] = prev_lab
        return out

    @staticmethod
    def _renumber(labels, starts):
        """Numera los hablantes por orden de primera aparición (0, 1, 2...)."""
        mapping = {}
        for i in np.argsort(starts, kind="stable"):
            mapping.setdefault(labels[i], len(mapping))
        return [mapping[lab] for lab in labels]
