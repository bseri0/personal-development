"""A small road network: how long and how far between two points, driving on real streets."""
import geopandas as gpd, networkx as nx
import numpy as np
from pyproj import Geod
from scipy.spatial import cKDTree

UTM = "EPSG:32618"            # metres, zone 18N: covers central and eastern Pennsylvania
MPH = {"motorway": 60, "trunk": 50, "primary": 36, "secondary": 34, "tertiary": 30, "unclassified": 28, "residential": 23}


class Streets:
    def __init__(self, path):
        self.lines = gpd.read_file(path)
        graph, geod = nx.DiGraph(), Geod(ellps="WGS84")
        for line, kind, link, oneway in zip(self.lines.geometry, self.lines.kind, self.lines.link, self.lines.oneway):
            speed = (35 if link else MPH[kind]) * 0.44704
            c = [(round(x, 6), round(y, 6)) for x, y in line.coords]
            for a, b in zip(c, c[1:]):
                m = geod.inv(*a, *b)[2]
                for u, v in [(a, b)] + ([] if oneway else [(b, a)]):
                    graph.add_edge(u, v, metres=m, seconds=m / speed)
        # keep the part where every point can reach every other one
        self.graph = graph.subgraph(max(nx.strongly_connected_components(graph), key=len)).copy()
        self.nodes = list(self.graph)
        pts = gpd.GeoSeries(gpd.points_from_xy(*zip(*self.nodes)), crs="EPSG:4326").to_crs(UTM)
        self.tree = cKDTree(np.c_[pts.x, pts.y])

    def nearest(self, points):
        """Street node closest to each point of a GeoSeries."""
        p = points.to_crs(UTM)
        return [self.nodes[i] for i in self.tree.query(np.c_[p.x, p.y])[1]]

    def path(self, a, b):
        return nx.dijkstra_path(self.graph, a, b, weight="seconds")

    def total(self, path, what):
        return sum(self.graph[a][b][what] for a, b in zip(path, path[1:]))
